import { mkdirSync } from "node:fs";
import { buildServer } from "./server";
import { DEFAULT_AVATAR_UPLOAD_DIR } from "./services/avatar-storage.service";

// uploads/ é gitignored: num clone novo a pasta não existe e o
// @fastify/static avisa na subida
mkdirSync(DEFAULT_AVATAR_UPLOAD_DIR, { recursive: true });

const app = buildServer({ logger: true });
const port = Number(process.env.PORT ?? 3333);

app.listen({ port, host: "0.0.0.0" }).catch((error) => {
  app.log.error(error);
  process.exit(1);
});
