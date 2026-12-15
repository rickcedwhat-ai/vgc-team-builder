# Mirror Pad

Run `npm run mirror` on a Mac with Swift and iPhone Mirroring. The helper tests whether keyboard presses can reach a specific page in iPhone Safari. It does not control Champions.

1. Join the same Wi-Fi on both devices. Scan the QR code with the iPhone, open the pad in Safari, then lock the phone.
2. Connect iPhone Mirroring. Keep the 12 tiles visible. In the Mac helper, click **Check mirrored pad**. Screen & System Audio Recording permission lets it check the window for the colored rails. If macOS quits the helper, run the command again.
3. After the helper finds all 12 targets, press an arrow in the helper. macOS requires **Privacy & Security → Accessibility** to send clicks. After enabling Mirror Pad, focus the helper and try again.
4. Check the yellow tile and tap count on the mirrored page. Try each arrow, the top-row digits 1–4 and Shift with those same digits. The footer counts distinct targets. The helper's “Sent” message alone does not confirm delivery.

Keep both windows visible and avoid changing apps while sending a key. The helper briefly brings the mirror forward to click and then returns focus. It ignores key repeat. It checks a single frame on demand and stores no screenshots.

Closing the helper stops its separate static page server on port 5190. The server exposes no roster or input routes. On a Mac with multiple network interfaces, set `MIRROR_IP` to the Wi-Fi address if the QR code points at the wrong interface. You can revoke both permissions in Privacy & Security after the experiment.

## Testing fast input

The helper queues up to three more presses. Each expires after half a second. Escape in the helper, an unrelated app taking focus, a full queue or a failed check clears pending input. Held keys do not repeat. No tap is retried. macOS can still route a press to the mirror while it has focus.

Start with a fresh helper and reload the Safari pad. Try a shuffled set of twelve inputs. Compare the helper's received and sent counts to Safari's tap count and compare both sequences. Both displays keep the last twelve in order. A lower received count indicates a key never reached the helper. A lower sent count indicates the helper stopped or rejected input. A lower Safari count means a posted click has no matching tap.

Run the offline checks from the project root with `swiftc scripts/mirror/test/main.swift scripts/mirror/Grid.swift scripts/mirror/InputQueue.swift -o .cache/check-queue && .cache/check-queue` after the first build.

The helper is signed locally. Rebuilding it can invalidate the two macOS grants. If a switch already looks enabled but macOS asks again, quit the helper, remove its old entry from that permission list and add the rebuilt `.cache/Mirror Pad.app`. Reopen the helper before testing.
