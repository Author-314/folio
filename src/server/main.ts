import { Service } from "./service.ts";
import { serve } from "./http.ts";
const db = new Service(process.env.FOLIO_DIR ?? ".local/demo"),
  port = Number(process.env.PORT ?? 4317);
db.provision();
const server = serve(db, port).on("listening", () =>
  console.log(
    "Folio running at http://127.0.0.1:" +
      port +
      " — sign in with reviewer.key from the data directory",
  ),
);
for (const signal of ["SIGINT", "SIGTERM"] as const) {
  process.once(signal, () => {
    server.close(() => {
      db.db.close();
      process.exit(0);
    });
    setTimeout(() => server.closeAllConnections(), 5000).unref();
  });
}
