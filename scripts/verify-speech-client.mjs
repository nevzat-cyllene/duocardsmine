import assert from "node:assert/strict";
import { moduleLoader } from "./load-ts-module.mjs";

let browserSpeaks = 0;
class AudioMock {
  paused = true; readyState = 4; src = ""; currentTime = 0; muted = false;
  play() { this.paused = false; return Promise.resolve(); }
  pause() { this.paused = true; }
  load() {}
  removeAttribute() {}
}
globalThis.window = {
  AudioContext: undefined,
  setTimeout, clearTimeout,
  addEventListener() {},
  speechSynthesis: {
    getVoices: () => [{ name: "Microsoft David", lang: "en-US" }],
    addEventListener() {}, resume() {}, cancel() {}, speak() { browserSpeaks += 1; },
  },
};
globalThis.document = { visibilityState: "visible", addEventListener() {} };
globalThis.Audio = AudioMock;
globalThis.fetch = async () => new Response("unavailable", { status: 503 });
globalThis.SpeechSynthesisUtterance = class {};

const load = moduleLoader({ "@/lib/learn-options": { readLearnOptions: () => ({ sound: true, accent: "US", slowAudio: false, kuSpeaker: "kurmanji_6" }) } });
const { speakText } = load("lib/speech.ts");
speakText("Andrew only", { lang: "en-US", force: true });
await new Promise((resolve) => setTimeout(resolve, 100));
assert.equal(browserSpeaks, 0, "English neural failure must never play a robotic OS voice");

delete globalThis.window;
delete globalThis.document;
delete globalThis.Audio;
delete globalThis.fetch;
delete globalThis.SpeechSynthesisUtterance;
console.log("Speech client: English stays on Andrew/Ryan neural and never falls back to a robotic OS voice.");
