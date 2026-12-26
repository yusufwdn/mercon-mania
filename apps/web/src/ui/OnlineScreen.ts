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
  type ServerMessage,
} from "@mercon-mania/protocol";
import { clothHex, defaultLook, parseLook } from "../character/look";
import { loadLook } from "../character/lookStorage";
import { RoomConnection } from "../net/RoomConnection";
import { inviteLink, serverUrl } from "../net/serverUrl";
import { loadName, saveName, writeRoomCodeToUrl } from "../online/onlineStorage";
import { describeRoomSettings } from "../settings/roundSettings";

/**
 * Bagian layar yang tampil:
 * - entry: isi nama, lalu Bikin room atau ketik kode dan Gabung.
 * - connecting: menunggu server menjawab.
 * - lobby: sudah di dalam room, melihat anggota lain dan menekan Siap.
 */
type Phase = "entry" | "connecting" | "lobby";

/** Teks untuk setiap penolakan dari server. */
const ERROR_TEXT: Readonly<Record<ErrorCode, string>> = {
  badMessage: "Pesan ke server rusak. Coba muat ulang halaman.",
  versionMismatch: "Versi game beda dengan server. Muat ulang halaman.",
  roomNotFound: "Room tidak ditemukan. Cek lagi kodenya.",
  roomFull: "Room sudah penuh (8 pemain).",
  notHost: "Hanya host yang boleh mengubah pengaturan.",
  notInRoom: "Kamu belum masuk room.",
  alreadyInRoom: "Kamu sudah ada di room.",
};

/**
 * Layar Main online: masuk room dan menunggu di lobby (keputusan v0.5 4A).
 *
 * Dibuat sekali dari main.ts. Koneksi ke server baru dibuka saat pemain menekan Bikin
 * room atau Gabung, dan ditutup saat keluar dari layar ini, jadi membuka layar judul
 * tanpa server yang jalan tidak memunculkan error.
 *
 * Seperti layar lain, kembali ke layar judul hanya dicatat (takeBackRequest) dan
 * dikerjakan main.ts di awal frame.
 *
 * Tombol: Esc = keluar room (di lobby) atau kembali ke layar judul (di entry),
 * Enter di kolom kode = Gabung.
 */
export class OnlineScreen {
  private readonly root: HTMLElement;
  private readonly entry: HTMLElement;
  private readonly lobbyView: HTMLElement;
  private readonly nameInput: HTMLInputElement;
  private readonly codeInput: HTMLInputElement;
  private readonly status: HTMLElement;
  private readonly roomTitle: HTMLElement;
  private readonly linkText: HTMLElement;
  private readonly settingsText: HTMLElement;
  private readonly memberList: HTMLElement;
  private readonly readyButton: HTMLButtonElement;
  private readonly readyCount: HTMLElement;

  private visible = false;
  private backRequested = false;
  private phase: Phase = "entry";
  private connection: RoomConnection | null = null;
  /** Slot milik pemain ini di room, null sebelum pesan "joined". */
  private mySlot: number | null = null;
  private lobby: LobbyState | null = null;

  constructor(parent: HTMLElement) {
    this.root = document.createElement("div");
    this.root.id = "online";
    this.root.className = "menu-panel";
    this.root.hidden = true;
    const box = document.createElement("div");
    box.className = "menu-box online-box";
    const heading = document.createElement("h2");
    heading.textContent = "Main online";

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
    this.settingsText = document.createElement("p");
    this.settingsText.className = "online-settings";
    this.memberList = document.createElement("ol");
    this.memberList.className = "online-members";
    this.readyButton = createButton("Siap", () => this.toggleReady());
    this.readyCount = document.createElement("span");
    this.readyCount.className = "menu-note";
    this.lobbyView = this.buildLobby();

    this.status = document.createElement("p");
    this.status.className = "online-status";

    box.append(heading, this.entry, this.lobbyView, this.status);
    this.showPhase("entry");
    this.root.append(box);
    parent.append(this.root);

    window.addEventListener("keydown", (event) => {
      if (this.visible && event.code === "Escape") {
        this.goBack();
      }
    });
  }

  get isVisible(): boolean {
    return this.visible;
  }

  /** Membuka layar. `roomCode` dari link undangan (?room=) langsung mengisi kolom kode. */
  open(roomCode: string | null): void {
    this.root.hidden = false;
    this.visible = true;
    this.backRequested = false;
    this.nameInput.value = loadName();
    this.codeInput.value = roomCode ?? "";
    this.showPhase("entry");
    this.setStatus("");
    (this.nameInput.value === "" ? this.nameInput : this.codeInput).focus();
  }

  /** Menutup layar dan koneksinya. */
  close(): void {
    this.disconnect();
    this.root.hidden = true;
    this.visible = false;
    this.backRequested = false;
  }

  /** True sekali setelah pemain minta kembali ke layar judul. */
  takeBackRequest(): boolean {
    const requested = this.backRequested;
    this.backRequested = false;
    return requested;
  }

  private buildEntry(): HTMLElement {
    const section = document.createElement("div");
    section.append(
      createRow("Nama", this.nameInput),
      createRow("Room baru", createButton("Bikin room", () => this.create())),
      createRow("Gabung room", this.codeInput, createButton("Gabung", () => this.join())),
      createActions(createButton("Kembali (Esc)", () => this.goBack())),
    );
    return section;
  }

  private buildLobby(): HTMLElement {
    const section = document.createElement("div");
    const header = document.createElement("div");
    header.className = "online-room-header";
    header.append(this.roomTitle, createButton("Salin link", () => void this.copyLink()));
    const actions = createActions(this.readyCount, this.readyButton, createButton("Keluar (Esc)", () => this.goBack()));
    section.append(header, this.linkText, this.settingsText, this.memberList, actions);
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
      this.setStatus(`Kode room terdiri dari ${ROOM_CODE_LENGTH} huruf, misalnya KTPB.`);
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

  /** Membuka koneksi baru dan mengirim `firstMessage` begitu terbuka. */
  private connect(firstMessage: ClientMessage): void {
    if (this.phase !== "entry") {
      return;
    }
    this.disconnect();
    const url = serverUrl(window.location, import.meta.env.VITE_SERVER_URL);
    this.showPhase("connecting");
    this.setStatus("Menghubungkan ke server...");
    this.connection = new RoomConnection(url, {
      onOpen: () => this.connection?.send(firstMessage),
      onMessage: (message) => this.handleMessage(message),
      onClose: (everOpened) => this.handleClose(everOpened, url),
    });
  }

  private handleMessage(message: ServerMessage): void {
    switch (message.type) {
      case "joined":
        this.mySlot = message.slot;
        writeRoomCodeToUrl(message.code);
        this.setStatus("");
        return;
      case "lobby":
        this.lobby = message.lobby;
        this.showPhase("lobby");
        this.renderLobby(message.lobby);
        return;
      case "left":
        this.returnToEntry("");
        return;
      case "error":
        this.handleError(message.error);
        return;
    }
  }

  /** Penolakan saat masuk room mengembalikan pemain ke entry; penolakan di lobby cukup ditampilkan. */
  private handleError(error: ErrorCode): void {
    if (this.phase === "lobby") {
      this.setStatus(ERROR_TEXT[error]);
      return;
    }
    this.returnToEntry(ERROR_TEXT[error]);
  }

  private handleClose(everOpened: boolean, url: string): void {
    this.connection = null;
    const text = everOpened
      ? "Koneksi ke server putus."
      : `Tidak bisa terhubung ke server di ${url}. Sudah jalankan pnpm dev:server?`;
    this.returnToEntry(text);
  }

  /** Kembali ke entry dengan pesan, menutup koneksi dan menghapus kode room dari URL. */
  private returnToEntry(statusText: string): void {
    this.disconnect();
    writeRoomCodeToUrl(null);
    this.showPhase("entry");
    this.setStatus(statusText);
  }

  /** Esc atau tombol Kembali/Keluar: dari lobby kembali ke entry, dari entry ke layar judul. */
  private goBack(): void {
    if (this.phase === "entry") {
      this.backRequested = true;
      return;
    }
    if (this.phase === "lobby") {
      this.connection?.send({ type: "leaveRoom" });
    }
    this.returnToEntry("");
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
    this.roomTitle.textContent = `Room ${lobby.code}`;
    this.linkText.textContent = `Ajak teman: ${inviteLink(window.location, lobby.code)}`;
    this.settingsText.textContent = `Diatur host: ${describeRoomSettings(lobby.settings)}`;
    this.memberList.replaceChildren(...this.buildMemberRows(lobby));
    const me = this.findMe();
    this.readyButton.textContent = me?.ready === true ? "Batal siap" : "Siap";
    const readyMembers = lobby.members.filter((member) => member.ready).length;
    this.readyCount.textContent = `${readyMembers} dari ${lobby.members.length} siap`;
  }

  /** Satu baris per slot P1-P8: anggota yang ada, atau slot kosong. */
  private buildMemberRows(lobby: LobbyState): HTMLElement[] {
    const rows: HTMLElement[] = [];
    for (let slot = 0; slot < MAX_ROOM_PLAYERS; slot++) {
      const member = lobby.members.find((candidate) => candidate.slot === slot);
      rows.push(member === undefined ? this.buildEmptyRow(slot, lobby) : this.buildMemberRow(member, lobby));
    }
    return rows;
  }

  private buildMemberRow(member: LobbyMember, lobby: LobbyState): HTMLElement {
    const row = document.createElement("li");
    const look = parseLook(member.look) ?? defaultLook(member.slot);
    const swatch = document.createElement("span");
    swatch.className = "online-swatch";
    swatch.style.background = `#${clothHex(look.topColor).toString(16).padStart(6, "0")}`;
    const name = document.createElement("span");
    name.className = "online-member-name";
    const tags = [member.slot === lobby.hostSlot ? "host" : "", member.slot === this.mySlot ? "kamu" : ""]
      .filter((tag) => tag !== "")
      .join(", ");
    name.textContent = `P${member.slot + 1}  ${member.name}${tags === "" ? "" : `  (${tags})`}`;
    const ready = document.createElement("span");
    ready.className = member.ready ? "online-ready" : "online-waiting";
    ready.textContent = member.ready ? "Siap" : "Belum siap";
    row.append(swatch, name, ready);
    return row;
  }

  private buildEmptyRow(slot: number, lobby: LobbyState): HTMLElement {
    const row = document.createElement("li");
    row.className = "online-empty";
    row.textContent = `P${slot + 1}  ${lobby.settings.fillWithBots ? "kosong, diisi bot" : "kosong"}`;
    return row;
  }

  private findMe(): LobbyMember | undefined {
    return this.lobby?.members.find((member) => member.slot === this.mySlot);
  }

  private showPhase(phase: Phase): void {
    this.phase = phase;
    this.entry.hidden = phase === "lobby";
    this.lobbyView.hidden = phase !== "lobby";
    for (const control of this.entry.querySelectorAll<HTMLInputElement | HTMLButtonElement>("input, button")) {
      control.disabled = phase === "connecting";
    }
  }

  private setStatus(text: string): void {
    this.status.textContent = text;
  }

  private disconnect(): void {
    this.connection?.close();
    this.connection = null;
    this.mySlot = null;
    this.lobby = null;
  }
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

/** Satu baris berlabel seperti di layar Atur ronde. */
function createRow(label: string, ...controls: HTMLElement[]): HTMLElement {
  const row = document.createElement("div");
  row.className = "menu-row";
  const labelElement = document.createElement("span");
  labelElement.className = "menu-label";
  labelElement.textContent = label;
  const items = document.createElement("div");
  items.className = "menu-items";
  items.append(...controls);
  row.append(labelElement, items);
  return row;
}

function createActions(...controls: HTMLElement[]): HTMLElement {
  const actions = document.createElement("div");
  actions.className = "menu-actions";
  actions.append(...controls);
  return actions;
}
