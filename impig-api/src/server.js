import "dotenv/config";
import { createApp } from "./app.js";

createApp().listen(process.env.PORT, () =>
  console.log("API running on port", process.env.PORT),
);
