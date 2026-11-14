import assert from "node:assert/strict";
import { moduleLoader } from "./load-ts-module.mjs";

const { beginSwipe, moveSwipe, endSwipe, swipeResult } = moduleLoader()("lib/swipe-gesture.ts");

assert.equal(swipeResult(60, 0), "correct");
assert.equal(swipeResult(-60, 0), "again");
assert.equal(swipeResult(20, 0), null);
assert.equal(swipeResult(20, 0.4), "correct");
assert.equal(swipeResult(-20, -0.4), "again");
assert.equal(swipeResult(20, 0.2), null, "A short slow move stays a tap");

// The finger can leave before React re-renders. The gesture object itself must
// still know the swipe happened.
const gesture = beginSwipe(100, 0);
assert.equal(moveSwipe(gesture, 180, 30), 80);
assert.equal(endSwipe(gesture), "correct");
assert.equal(endSwipe(gesture), null, "A finished swipe cannot commit twice");
assert.equal(moveSwipe(gesture, 400, 40), null);

const flick = beginSwipe(200, 0);
moveSwipe(flick, 180, 20);
assert.equal(endSwipe(flick), "again");

console.log("verify-swipe-gesture: ok");
