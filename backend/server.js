import "dotenv/config";
import express from "express";
import cors from "cors";
import { waterApi } from "./waterApi.js";

const app = express();
app.use(cors());
app.use(express.json());
app.use("/api/water", waterApi);

const PORT = process.env.PORT || 5000;
const server = app.listen(PORT, () => console.log("API running on port", PORT));
server.on("error", (e) => console.error("LISTEN ERROR:", e.message));
process.on("uncaughtException", (e) => console.error("CRASH:", e));
process.on("unhandledRejection", (e) => console.error("REJECTION:", e));
process.on("exit", (c) => console.log("Process exiting with code", c));