import {
  MAX_NAME_LENGTH,
  MAX_ROOM_PLAYERS,
  normalizeRoomCode,
  PROTOCOL_VERSION,
  ROOM_CODE_LENGTH,
  type ClientMessage,
  type ErrorCode,
  type LobbyMember,
  type LobbyState,
  type RoomSettings,
  type ServerMessage,
} from "@mercon-mania/protocol";
import { defaultLook, parseLook, type CharacterLook } from "../character/look";
import { loadLook } from "../character/lookStorage";
import type { NetOptions } from "../net/netOptions";
import { RoomConnection } from "../net/RoomConnection";
import { inviteLink, serverUrl } from "../net/serverUrl";
import type { OnlineInput } from "../online/onlineInput";
import { loadName, loadSeat, saveName, saveSeat, writeRoomCodeToUrl } from "../online/onlineStorage";
import { LobbyStage, type LobbySlot } from "../render/LobbyStage";
import { roomSettingsCards } from "./settingsCards";
import { SettingsForm } from "./SettingsForm";
import { withKeyHint } from "./keyHint";

/**
 * Bagian layar yang tampil:
 * - entry: isi nama, lalu Bikin room atau ketik kode dan Gabung.
 * - connecting: menunggu server menjawab.
 * - rejoining: halaman baru dimuat ulang dan sedang masuk lagi ke kursi lama. Hanya teks
 *   status yang tampil, tanpa kolom isian, karena biasanya hanya sepersekian detik.
 * - lobby: sudah di dalam room. Selama ronde berjalan fasenya tetap lobby, hanya layarnya
 *   disembunyikan (hideForRound), karena koneksi dan keanggotaan room tetap sama.
 * - reconnecting: koneksi putus tanpa sengaja dan sedang dicoba sambung lagi. Bagi
 *   main.ts masih dihitung "di dalam room", jadi tampilan ronde atau lobby tetap ada.
 */
type Phase = "entry" | "connecting" | "rejoining" | "lobby" | "reconnecting";

/** Pesan ronde yang diteruskan ke main.ts, bukan ditangani layar lobby. */
export type GameMessage = Extract<
  ServerMessage,
  { type: "roundStarted" | "snapshot" | "roundOver" | "seatControl" }
>;

/** Jeda percobaan sambung ulang pertama; berikutnya dua kali lipat sampai RECONNECT_MAX_DELAY_MS. */
const RECONNECT_FIRST_DELAY_MS = 500;
const RECONNECT_MAX_DELAY_MS = 4000;
/**
 * Berhenti mencoba setelah selama ini. Server memegang kursi lobby 30 detik dan kursi
 * ronde sampai rangkaian selesai; setelah satu menit gagal, server kemungkinan besar
 * memang tidak bisa dihubungi.
 */
const RECONNECT_GIVE_UP_MS = 60_000;

/**
 * Berapa lama Esc pertama di lobby "menunggu" Esc kedua. Esc sekali hanya menampilkan
 * peringatan, supaya pemain tidak keluar room karena salah pencet.
 */
const ESC_CONFIRM_MS = 2000;

/** Teks untuk setiap penolakan dari server. */
const ERROR_TEXT: Readonly<Record<ErrorCode, string>> = {
  badMessage: "Pesan ke server rusak. Coba muat ulang halaman.",
  versionMismatch: "Versi game beda dengan server. Muat ulang halaman.",
  roomNotFound: "Room tidak ditemukan. Cek lagi kodenya.",
  roomFull: "Room sudah penuh (8 pemain).",
  notHost: "Hanya host yang boleh melakukan itu.",
  notInRoom: "Kamu belum masuk room.",
  alreadyInRoom: "Kamu sudah ada di room.",
  notReady: "Tunggu semua pemain siap dulu.",
  notEnoughPlayers: "Butuh minimal 2 pemain, atau isi slot kosong dengan bot.",
  roundInProgress: "Room ini sedang bermain. Tunggu rangkaian rondenya selesai.",
  seatExpired: "Kursimu di room itu sudah dilepas. Gabung lagi sebagai pemain baru.",
};

/**
 * Layar Main online: masuk room, menunggu di lobby, dan (untuk host) mengatur dan memulai
 * ronde (keputusan v0.5 4A).
 *
 * Dibuat sekali dari main.ts. Layar ini pemilik koneksi ke server: koneksi dibuka saat
 * pemain menekan Bikin room atau Gabung, tetap hidup selama ronde online, dan ditutup
 * saat keluar room. Pesan ronde (roundStarted, snapshot, roundOver) tidak ditangani di
 * sini, tetapi diantrekan untuk main.ts (takeGameMessages).
 *
 * Seperti layar lain, kembali ke layar judul hanya dicatat (takeBackRequest) dan
 * dikerjakan main.ts di awal frame.
 *
 * Di lobby, pemain bisa mengganti nama (kolom nama) dan baju (tombol Ganti baju) sambil
 * menunggu. Ganti baju membuka layar Ganti baju di atas lobby tanpa memutus koneksi:
 * layar ini hanya mencatat permintaannya (takeCustomizeRequest), main.ts yang membuka
 * layar Ganti baju, lalu memanggil returnFromCustomize() setelah selesai.
 *
 * Koneksi yang putus tanpa sengaja disambung ulang otomatis (langkah 4): kode room dan
 * token dari pesan joined disimpan di sessionStorage, lalu dikirim dengan rejoinRoom.
 * Hal yang sama dipakai saat halaman dimuat ulang dengan ?room= di URL.
 *
 * Tombol: Esc di entry = kembali ke layar judul. Esc di lobby harus ditekan dua kali
 * dalam ESC_CONFIRM_MS untuk keluar room; tombol Keluar langsung keluar.
 * Enter di kolom kode = Gabung, Enter di kolom nama lobby = simpan nama.
 */
export class OnlineScreen {
  private readonly root: HTMLElement;
  private readonly heading: HTMLElement;
  private readonly entry: HTMLElement;
  private readonly lobbyView: HTMLElement;
  private readonly nameInput: HTMLInputElement;
  private readonly codeInput: HTMLInputElement;
  private readonly status: HTMLElement;
  private readonly roomTitle: HTMLElement;
  private readonly linkText: HTMLElement;
  private readonly stageBox: HTMLElement;
  private readonly settingsForm: SettingsForm<RoomSettings>;
  private readonly lobbyNameInput: HTMLInputElement;
  private readonly readyButton: HTMLButtonElement;
  private readonly startButton: HTMLButtonElement;
  private readonly lobbyNote: HTMLElement;

  private visible = false;
  private backRequested = false;
  private customizeRequested = false;
  /** Batas waktu Esc kedua untuk keluar room, 0 kalau Esc pertama belum ditekan. */
  private escConfirmUntilMs = 0;
  private phase: Phase = "entry";
  private connection: RoomConnection | null = null;
  private stage: LobbyStage | null = null;
  /** Slot milik pemain ini di room, null sebelum pesan "joined". */
  private mySlot: number | null = null;
  private lobby: LobbyState | null = null;
  private gameMessages: GameMessage[] = [];
  /** Percobaan sambung ulang: urutan percobaan, waktu mulai, dan timer percobaan berikutnya. */
  private reconnectAttempt = 0;
  private reconnectStartedMs = 0;
  private reconnectTimer: ReturnType<typeof setTimeout> | null = null;

  constructor(
    parent: HTMLElement,
    private readonly net: NetOptions,
  ) {
    this.root = document.createElement("div");
    this.root.id = "online";
    this.root.className = "menu-panel";
    this.root.hidden = true;
    const box = document.createElement("div");
    this.heading = document.createElement("h2");
    this.heading.textContent = "Main online";
    box.className = "menu-box online-box";

    this.nameInput = createInput("Nama kamu", MAX_NAME_LENGTH);
    this.codeInput = createInput("KODE", ROOM_CODE_LENGTH);
    this.codeInput.classList.add("online-code-input");
    this.codeInput.addEventListener("keydown", (event) => {
      if (event.code === "Enter" || event.code === "NumpadEnter") {
        this.join();
      }
    });
    this.entry = this.buildEntry();

    this.roomTitle = document.createElement("h3");
    this.linkText = document.createElement("p");
    this.linkText.className = "menu-note online-link";
    this.stageBox = document.createElement("div");
    this.stageBox.className = "lobby-stage";
    this.settingsForm = new SettingsForm<RoomSettings>(
      (settings) => this.connection?.send({ type: "updateSettings", settings }),
      true,
    );
    this.lobbyNameInput = createInput("Nama kamu", MAX_NAME_LENGTH);
    this.lobbyNameInput.classList.add("online-lobby-name");
    this.lobbyNameInput.addEventListener("keydown", (event) => {
      if (event.code === "Enter" || event.code === "NumpadEnter") {
        this.lobbyNameInput.blur();
      }
    });
    this.lobbyNameInput.addEventListener("change", () => this.sendProfile(loadLook(0)));
    this.readyButton = createButton("Siap", () => this.toggleReady());
    this.startButton = createButton("Mulai", () => this.connection?.send({ type: "startRound" }));
    this.startButton.classList.add("primary");
    this.lobbyNote = document.createElement("span");
    this.lobbyNote.className = "menu-note";
    this.lobbyView = this.buildLobby();

    this.status = document.createElement("p");
    this.status.className = "online-status";

    box.append(this.heading, this.entry, this.lobbyView, this.status);
    this.root.append(box);
    parent.append(this.root);
    this.showPhase("entry");

    window.addEventListener("keydown", (event) => {
      if (this.visible && event.code === "Escape") {
        this.goBack();
      }
    });
    window.addEventListener("resize", () => this.stage?.resize());
  }

  get isVisible(): boolean {
    return this.visible;
  }

  /** Sudah di dalam room (lobby atau sedang bermain), termasuk saat sedang menyambung ulang. */
  get isInRoom(): boolean {
    return this.phase === "lobby" || this.phase === "reconnecting";
  }

  /** Koneksi putus dan sedang dicoba sambung lagi. Ronde online menampilkan pemberitahuan. */
  get isReconnecting(): boolean {
    return this.phase === "reconnecting";
  }

  /** Room sedang menjalankan rangkaian ronde. */
  get isRoomPlaying(): boolean {
    return this.lobby?.playing === true;
  }

  /**
   * Membuka layar. `roomCode` dari link undangan (?room=) langsung mengisi kolom kode.
   * Kalau tab ini masih menyimpan kursi di room itu (halaman baru dimuat ulang), langsung
   * mencoba masuk lagi ke kursi tersebut.
   */
  open(roomCode: string | null): void {
    this.showRoot();
    this.backRequested = false;
    this.nameInput.value = loadName();
    this.codeInput.value = roomCode ?? "";
    this.showPhase("entry");
    this.setStatus("");
    const seat = loadSeat();
    if (roomCode !== null && seat?.code === roomCode) {
      this.showPhase("rejoining");
      this.setStatus("Masuk lagi ke room...");
      this.openConnection({ type: "rejoinRoom", version: PROTOCOL_VERSION, code: seat.code, token: seat.token });
      return;
    }
    (this.nameInput.value === "" ? this.nameInput : this.codeInput).focus();
  }

  /** Tombol K di panel ?netdebug=1: putuskan koneksi seolah jaringan putus. */
  simulateConnectionDrop(): void {
    this.connection?.simulateDrop();
  }

  /** Menutup layar dan koneksinya. */
  close(): void {
    this.disconnect();
    this.hideRoot();
    this.backRequested = false;
  }

  /** Ronde online dimulai: sembunyikan lobby tetapi pertahankan koneksi. */
  hideForRound(): void {
    this.hideRoot();
  }

  /**
   * Kembali menampilkan layar setelah ronde: lobby kalau masih di room, atau entry dengan
   * pesan kenapa keluar (misalnya koneksi putus).
   */
  showAfterRound(): void {
    this.showRoot();
    this.showPhase(this.phase === "lobby" ? "lobby" : "entry");
    if (this.lobby !== null && this.phase === "lobby") {
      this.renderLobby(this.lobby);
    }
  }

  /** Pemain menekan Esc di tengah ronde: keluar room (kursinya diambil bot) lalu tampilkan entry. */
  leaveRoom(): void {
    this.connection?.send({ type: "leaveRoom" });
    this.returnToEntry("");
    this.showRoot();
  }

  /** Mengirim input bernomor pemain ke server selama ronde (satu per tick lokal). */
  sendInput(seq: number, input: OnlineInput): void {
    this.connection?.send({ type: "input", seq, move: input.move, bomb: input.bomb });
  }

  /** Ping ke server untuk HUD, null kalau belum terhubung atau belum ada pong. */
  get pingMs(): number | null {
    return this.connection?.pingMs ?? null;
  }

  /** Pesan ronde yang tiba sejak panggilan terakhir, urut kedatangan, lalu dikosongkan. */
  takeGameMessages(): GameMessage[] {
    const messages = this.gameMessages;
    this.gameMessages = [];
    return messages;
  }

  /** True sekali setelah pemain menekan Ganti baju di lobby. */
  takeCustomizeRequest(): boolean {
    const requested = this.customizeRequested;
    this.customizeRequested = false;
    return requested;
  }

  /**
   * Layar Ganti baju dibuka di atas lobby: sembunyikan lobby (dan panggungnya) tanpa
   * memutus koneksi. Status siap dilepas dulu, supaya host tidak bisa memulai ronde
   * selagi pemain ini masih memilih baju.
   */
  hideForCustomize(): void {
    const me = this.findMe();
    if (me?.ready === true) {
      this.connection?.send({ type: "setReady", ready: false });
    }
    this.hideRoot();
  }

  /** Kembali dari layar Ganti baju: tampilkan lobby lagi dan kirim baju baru ke server. */
  returnFromCustomize(look: CharacterLook): void {
    this.showAfterRound();
    if (this.phase === "lobby") {
      this.sendProfile(look);
    }
  }

  /** True sekali setelah pemain minta kembali ke layar judul. */
  takeBackRequest(): boolean {
    const requested = this.backRequested;
    this.backRequested = false;
    return requested;
  }

  /**
   * Layar masuk: kolom nama di atas, lalu dua kartu yang dipisah "atau", yaitu Bikin room
   * di kiri dan Gabung room di kanan, supaya dua aksi itu tidak tertukar.
   */
  private buildEntry(): HTMLElement {
    const section = document.createElement("div");
    const nameRow = document.createElement("label");
    nameRow.className = "online-name-row";
    const nameLabel = document.createElement("span");
    nameLabel.textContent = "Nama kamu";
    nameRow.append(nameLabel, this.nameInput);

    const createButtonElement = createButton("Bikin room", () => this.create());
    createButtonElement.classList.add("primary");
    const createCard = createEntryCard(
      "Room baru",
      "Kamu jadi host: atur ronde, lalu bagikan kode atau link ke teman.",
      createButtonElement,
    );
    const joinControls = document.createElement("div");
    joinControls.className = "online-join-controls";
    joinControls.append(this.codeInput, createButton("Gabung", () => this.join()));
    const joinCard = createEntryCard(
      "Gabung room",
      `Ketik ${ROOM_CODE_LENGTH} karakter kode room dari teman, lalu Enter.`,
      joinControls,
    );
    const divider = document.createElement("div");
    divider.className = "online-divider";
    divider.textContent = "atau";
    const cards = document.createElement("div");
    cards.className = "online-entry-cards";
    cards.append(createCard, divider, joinCard);

    section.append(nameRow, cards, createActions(withKeyHint(createButton("Kembali", () => this.goBack()), "Esc")));
    return section;
  }

  /**
   * Lobby: kode room dan link di atas, panggung karakter, lalu baris aksi. Kiri: kolom
   * nama dan Ganti baju (milik pemain ini). Kanan: status, Siap atau Mulai, dan Keluar.
   * Pengaturan ronde di bawahnya.
   */
  private buildLobby(): HTMLElement {
    const section = document.createElement("div");
    const header = document.createElement("div");
    header.className = "online-room-header";
    const titleBox = document.createElement("div");
    titleBox.append(this.roomTitle, this.linkText);
    header.append(titleBox, createButton("Salin link", () => void this.copyLink()));

    const profile = document.createElement("div");
    profile.className = "online-profile";
    profile.append(
      this.lobbyNameInput,
      createButton("Ganti baju", () => {
        this.customizeRequested = true;
      }),
    );
    const spacer = document.createElement("span");
    spacer.className = "spacer";
    const actions = createActions(
      profile,
      spacer,
      this.lobbyNote,
      this.readyButton,
      this.startButton,
      createButton("Keluar", () => this.leaveLobby()),
    );
    actions.classList.add("online-lobby-actions");
    section.append(header, this.stageBox, actions, this.settingsForm.element);
    return section;
  }

  /** Bikin room: buka koneksi, lalu kirim createRoom begitu terbuka. */
  private create(): void {
    const name = this.readName();
    this.connect({ type: "createRoom", version: PROTOCOL_VERSION, name, look: loadLook(0) });
  }

  /** Gabung: periksa kode di klien dulu supaya salah ketik langsung ketahuan tanpa ke server. */
  private join(): void {
    if (this.phase !== "entry") {
      return;
    }
    const code = normalizeRoomCode(this.codeInput.value);
    if (code === null) {
      this.setStatus(`Kode room terdiri dari ${ROOM_CODE_LENGTH} huruf atau angka, misalnya KTPB7X.`);
      this.codeInput.focus();
      return;
    }
    const name = this.readName();
    this.connect({ type: "joinRoom", version: PROTOCOL_VERSION, code, name, look: loadLook(0) });
  }

  /** Nama dari kolom isian, disimpan untuk lain kali. Kosong boleh: server memberi "Pemain N". */
  private readName(): string {
    const name = this.nameInput.value.trim();
    saveName(name);
    return name;
  }

  /** Dari entry: membuka koneksi baru dan mengirim `firstMessage` begitu terbuka. */
  private connect(firstMessage: ClientMessage): void {
    if (this.phase !== "entry") {
      return;
    }
    this.disconnect();
    this.showPhase("connecting");
    this.setStatus("Menghubungkan ke server...");
    this.openConnection(firstMessage);
  }

  /**
   * Membuka koneksi ke server room. Dipakai connect() dari entry, dan percobaan sambung
   * ulang yang mempertahankan isi lobby dan slot selama menunggu.
   */
  private openConnection(firstMessage: ClientMessage): void {
    this.connection?.close();
    const url = serverUrl(window.location, import.meta.env.VITE_SERVER_URL, import.meta.env.PROD);
    this.connection = new RoomConnection(
      url,
      {
        onOpen: () => this.connection?.send(firstMessage),
        onMessage: (message) => this.handleMessage(message),
        onClose: (everOpened) => this.handleClose(everOpened, url),
      },
      this.net,
    );
  }

  private handleMessage(message: ServerMessage): void {
    switch (message.type) {
      case "joined":
        this.mySlot = message.slot;
        saveSeat({ code: message.code, token: message.token });
        writeRoomCodeToUrl(message.code);
        this.stopReconnecting();
        // Saat masuk lagi, "Masuk lagi ke room..." tetap tampil sampai pesan lobby
        // menentukan layar berikutnya, supaya tidak ada kotak kosong sesaat.
        if (this.phase !== "rejoining") {
          this.setStatus("");
        }
        return;
      case "lobby": {
        const arriving = this.phase !== "lobby";
        this.lobby = message.lobby;
        if (arriving) {
          this.showPhase("lobby");
          this.setStatus("");
        }
        if (arriving && message.lobby.playing) {
          // Masuk lagi di tengah rangkaian ronde: server langsung mengirim roundStarted
          // sesudah pesan ini. Lobby tidak digambar, supaya tidak muncul sekilas sebelum
          // main.ts pindah ke tampilan ronde di frame berikutnya.
          this.hideRoot();
          return;
        }
        if (this.visible) {
          this.renderLobby(message.lobby);
        }
        return;
      }
      case "left":
        this.returnToEntry("");
        return;
      case "error":
        this.handleError(message.error);
        return;
      case "roundStarted":
      case "snapshot":
      case "roundOver":
      case "seatControl":
        this.gameMessages.push(message);
        return;
      case "pong":
        // Pong sudah ditangani RoomConnection dan tidak pernah sampai ke sini.
        return;
    }
  }

  /**
   * Penolakan saat masuk room mengembalikan pemain ke entry; penolakan di lobby cukup
   * ditampilkan. Kalau kursi lama sudah dilepas (seatExpired), kode roomnya tetap diisi di
   * kolom kode supaya pemain bisa langsung gabung lagi sebagai pemain baru.
   */
  private handleError(error: ErrorCode): void {
    if (this.phase === "lobby") {
      this.setStatus(ERROR_TEXT[error]);
      return;
    }
    const code = loadSeat()?.code ?? "";
    this.returnToEntry(ERROR_TEXT[error]);
    if (error === "seatExpired") {
      this.codeInput.value = code;
    }
  }

  /**
   * Koneksi tertutup tanpa kita minta. Kalau pemain sedang di room dan kursinya tersimpan,
   * coba sambung lagi; selain itu kembali ke entry dengan penjelasan.
   */
  private handleClose(everOpened: boolean, url: string): void {
    this.connection = null;
    if ((this.phase === "lobby" || this.phase === "reconnecting") && loadSeat() !== null) {
      this.scheduleReconnect();
      return;
    }
    const text = everOpened
      ? "Koneksi ke server putus."
      : `Tidak bisa terhubung ke server di ${url}. Sudah jalankan pnpm dev:server?`;
    this.returnToEntry(text);
  }

  /**
   * Menjadwalkan satu percobaan sambung ulang dengan jeda yang makin panjang: 0,5 s, 1 s,
   * 2 s, lalu 4 s seterusnya. Kalau sudah RECONNECT_GIVE_UP_MS sejak koneksi putus,
   * berhenti dan kembali ke entry.
   */
  private scheduleReconnect(): void {
    const now = performance.now();
    if (this.phase !== "reconnecting") {
      this.showPhase("reconnecting");
      this.reconnectAttempt = 0;
      this.reconnectStartedMs = now;
    }
    const seat = loadSeat();
    if (seat === null || now - this.reconnectStartedMs > RECONNECT_GIVE_UP_MS) {
      this.returnToEntry("Koneksi ke server putus.");
      return;
    }
    const delay = Math.min(RECONNECT_FIRST_DELAY_MS * 2 ** this.reconnectAttempt, RECONNECT_MAX_DELAY_MS);
    this.reconnectAttempt += 1;
    this.setStatus("Koneksi putus. Menyambung ulang...");
    this.reconnectTimer = setTimeout(() => {
      this.reconnectTimer = null;
      this.openConnection({ type: "rejoinRoom", version: PROTOCOL_VERSION, code: seat.code, token: seat.token });
    }, delay);
  }

  private stopReconnecting(): void {
    if (this.reconnectTimer !== null) {
      clearTimeout(this.reconnectTimer);
      this.reconnectTimer = null;
    }
    this.reconnectAttempt = 0;
  }

  /**
   * Kembali ke entry dengan pesan, menutup koneksi, menghapus kode room dari URL, dan
   * melupakan kursi yang tersimpan (keluar room, atau sambung ulang sudah tidak mungkin).
   */
  private returnToEntry(statusText: string): void {
    this.disconnect();
    saveSeat(null);
    writeRoomCodeToUrl(null);
    this.showPhase("entry");
    this.setStatus(statusText);
  }

  /**
   * Esc atau tombol Kembali. Dari entry kembali ke layar judul. Di lobby, Esc pertama
   * hanya menampilkan peringatan, Esc kedua dalam ESC_CONFIRM_MS baru keluar room.
   */
  private goBack(): void {
    if (this.phase === "entry") {
      this.backRequested = true;
      return;
    }
    if (this.phase === "connecting") {
      this.returnToEntry("");
      return;
    }
    const now = performance.now();
    if (now < this.escConfirmUntilMs) {
      this.leaveLobby();
      return;
    }
    this.setStatus("Tekan Esc sekali lagi untuk keluar room.");
    this.escConfirmUntilMs = now + ESC_CONFIRM_MS;
  }

  /** Keluar room (tombol Keluar atau Esc kedua): beri tahu server, lalu kembali ke entry. */
  private leaveLobby(): void {
    this.connection?.send({ type: "leaveRoom" });
    this.returnToEntry("");
  }

  /** Mengirim nama dari kolom nama lobby dan `look` ke server. Nama juga disimpan untuk lain kali. */
  private sendProfile(look: CharacterLook): void {
    const name = this.lobbyNameInput.value.trim();
    saveName(name);
    this.connection?.send({ type: "updateProfile", name, look });
  }

  private toggleReady(): void {
    const me = this.findMe();
    if (me !== undefined) {
      this.connection?.send({ type: "setReady", ready: !me.ready });
    }
  }

  private async copyLink(): Promise<void> {
    if (this.lobby === null) {
      return;
    }
    try {
      await navigator.clipboard.writeText(inviteLink(window.location, this.lobby.code));
      this.setStatus("Link undangan disalin.");
    } catch (error: unknown) {
      console.warn("Invite link could not be copied", error);
      this.setStatus("Gagal menyalin. Salin link di atas secara manual.");
    }
  }

  private renderLobby(lobby: LobbyState): void {
    const isHost = this.mySlot === lobby.hostSlot;
    this.roomTitle.textContent = `Room ${lobby.code}`;
    this.linkText.textContent = `Ajak teman: ${inviteLink(window.location, lobby.code)}`;
    this.ensureStage().setSlots(this.buildSlots(lobby), lobby.settings.fillWithBots ? "bot" : "kosong");
    this.settingsForm.render(roomSettingsCards(lobby.settings), isHost && !lobby.playing);

    const me = this.findMe();
    // Kolom nama tidak ditimpa selagi diketik, supaya lobby yang datang tidak menghapus ketikan.
    if (me !== undefined && document.activeElement !== this.lobbyNameInput) {
      this.lobbyNameInput.value = me.name;
    }
    this.readyButton.hidden = isHost;
    this.readyButton.textContent = me?.ready === true ? "Batal siap" : "Siap";
    this.readyButton.classList.toggle("primary", me?.ready !== true);
    this.startButton.hidden = !isHost;
    const blocker = startBlocker(lobby);
    this.startButton.disabled = blocker !== null || lobby.playing;
    this.lobbyNote.textContent = lobby.playing ? "Sedang bermain..." : (blocker ?? "Semua siap!");
    this.roomTitle.title = isHost ? "Kamu host room ini" : "";
  }

  /** Isi 8 panggung karakter dari anggota lobby. */
  private buildSlots(lobby: LobbyState): (LobbySlot | null)[] {
    return Array.from({ length: MAX_ROOM_PLAYERS }, (_, slot) => {
      const member = lobby.members.find((candidate) => candidate.slot === slot);
      if (member === undefined) {
        return null;
      }
      const tags = [slot === lobby.hostSlot ? "host" : "", slot === this.mySlot ? "kamu" : ""]
        .filter((tag) => tag !== "")
        .join(", ");
      // Host tidak menekan Siap: menekan Mulai sudah berarti siap.
      const ready = member.connected && (member.ready || slot === lobby.hostSlot);
      const look = parseLook(member.look) ?? defaultLook(slot);
      return { look, name: member.name, tags, ready, connected: member.connected };
    });
  }

  /** Panggung karakter dibuat saat lobby pertama kali tampil, dan dilepas saat lobby disembunyikan. */
  private ensureStage(): LobbyStage {
    if (this.stage === null) {
      this.stage = new LobbyStage(this.stageBox);
      this.stage.start();
    }
    return this.stage;
  }

  private releaseStage(): void {
    this.stage?.dispose();
    this.stage = null;
  }

  private findMe(): LobbyMember | undefined {
    return this.lobby?.members.find((member) => member.slot === this.mySlot);
  }

  private showPhase(phase: Phase): void {
    this.phase = phase;
    // Selama menyambung ulang, lobby yang terakhir tetap terlihat.
    const inRoom = phase === "lobby" || phase === "reconnecting";
    this.entry.hidden = inRoom || phase === "rejoining";
    this.lobbyView.hidden = !inRoom;
    // Di lobby, judul "Room KTPB7X" sudah menggantikan judul layar.
    this.heading.hidden = inRoom;
    for (const control of this.entry.querySelectorAll<HTMLInputElement | HTMLButtonElement>("input, button")) {
      control.disabled = phase === "connecting";
    }
    if (!inRoom) {
      this.releaseStage();
    }
  }

  private showRoot(): void {
    this.root.hidden = false;
    this.visible = true;
  }

  private hideRoot(): void {
    this.root.hidden = true;
    this.visible = false;
    this.releaseStage();
  }

  private setStatus(text: string): void {
    this.status.textContent = text;
    this.escConfirmUntilMs = 0;
  }

  private disconnect(): void {
    this.stopReconnecting();
    this.connection?.close();
    this.connection = null;
    this.mySlot = null;
    this.lobby = null;
    this.gameMessages = [];
  }
}

/**
 * Alasan host belum bisa menekan Mulai, sama dengan pemeriksaan server (Room.startSeries),
 * atau null kalau sudah bisa. Ditampilkan di samping tombol supaya host tahu menunggu apa.
 */
function startBlocker(lobby: LobbyState): string | null {
  const away = lobby.members.filter((member) => !member.connected);
  if (away.length > 0) {
    return `Menunggu ${away.map((member) => member.name).join(", ")} tersambung lagi`;
  }
  const waiting = lobby.members.filter((member) => member.slot !== lobby.hostSlot && !member.ready);
  if (waiting.length > 0) {
    return `Menunggu ${waiting.map((member) => member.name).join(", ")} siap`;
  }
  if (!lobby.settings.fillWithBots && lobby.members.length < 2) {
    return "Butuh minimal 2 pemain atau nyalakan bot";
  }
  return null;
}

function createInput(placeholder: string, maxLength: number): HTMLInputElement {
  const input = document.createElement("input");
  input.type = "text";
  input.placeholder = placeholder;
  input.maxLength = maxLength;
  input.autocomplete = "off";
  input.spellcheck = false;
  return input;
}

function createButton(text: string, onClick: () => void): HTMLButtonElement {
  const button = document.createElement("button");
  button.type = "button";
  button.textContent = text;
  button.addEventListener("click", onClick);
  return button;
}

/** Satu kartu di layar masuk: judul, keterangan, dan kontrolnya di bawah. */
function createEntryCard(title: string, description: string, control: HTMLElement): HTMLElement {
  const card = document.createElement("section");
  card.className = "online-entry-card";
  const heading = document.createElement("h3");
  heading.textContent = title;
  const text = document.createElement("p");
  text.textContent = description;
  card.append(heading, text, control);
  return card;
}

function createActions(...controls: HTMLElement[]): HTMLElement {
  const actions = document.createElement("div");
  actions.className = "menu-actions";
  actions.append(...controls);
  return actions;
}
