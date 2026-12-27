# Image untuk deploy: satu proses Node yang menjalankan server room sekaligus mengirim
# halaman web hasil build. Dipakai Render (render.yaml), bisa juga dicoba lokal:
#   docker build -t mercon-mania .
#   docker run --rm -p 8790:8080 mercon-mania   -> buka http://localhost:8790

FROM node:24-slim

# Versi pnpm harus sama dengan packageManager di package.json. Dipasang lewat npm karena
# npm pasti ada di image Node, sedangkan corepack mulai dilepas dari Node versi baru.
RUN npm install -g pnpm@11.5.2

WORKDIR /app

# Manifest dulu, baru sisa kode. Selama dependency tidak berubah, Docker memakai ulang
# lapisan hasil pnpm install dan build berikutnya jauh lebih cepat.
COPY package.json pnpm-lock.yaml pnpm-workspace.yaml tsconfig.base.json ./
COPY packages/game/package.json packages/game/
COPY packages/protocol/package.json packages/protocol/
COPY apps/server/package.json apps/server/
COPY apps/web/package.json apps/web/
RUN pnpm install --frozen-lockfile

COPY packages packages
COPY apps apps
RUN pnpm build

# PORT di sini hanya nilai bawaan untuk docker run lokal. Render mengisi PORT sendiri
# (bawaannya 10000) saat container jalan, dan server membaca nilai itu.
ENV NODE_ENV=production
ENV PORT=8080
EXPOSE 8080

# Server dijalankan langsung dengan node + loader tsx (tanpa pnpm di tengah), supaya
# sinyal berhenti dari hosting sampai ke proses Node dan memori tidak terpakai proses pnpm.
WORKDIR /app/apps/server
CMD ["node", "--import", "tsx", "src/main.ts", "--serve-web"]
