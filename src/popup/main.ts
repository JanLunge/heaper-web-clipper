import { createApp } from "vue";
import { browserPlatform } from "@/browser/platform";
import PopupApp from "./PopupApp.vue";
import "@/styles.css";

createApp(PopupApp, { platform: browserPlatform }).mount("#app");

