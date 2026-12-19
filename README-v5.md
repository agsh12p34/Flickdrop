# FlickDrop 5.0 — setup

FlickDrop is a free web app with direct local Wi-Fi file transfers. The optional nearby discovery service exchanges device labels, permission requests and temporary connection details, not files.

## Step 1 — update your website

1. Unzip FlickDrop-v5.zip in the Files app.
2. Open your existing **Flickdrop** GitHub repository.
3. Use Add file → Upload files. Select the individual extracted files, not the ZIP or a containing folder. Replace any matching files.
4. Commit changes. Wait for GitHub Pages to finish deploying.
5. Open your usual FlickDrop website. Refresh twice if the previous cached version still appears.

QR pairing should already work, with no additional account or configuration.

## Step 2 — enable discovery (one-time)

1. On https://app.netlify.com/ sign in or create an eligible free account. Follow the service's account requirements. Stay on the free plan; do not upgrade or add billing.
2. Choose Add new project → Import an existing project (the exact button wording may vary).
3. Choose GitHub and authorize access to just the Flickdrop repository. Select Flickdrop and its existing publishing branch (usually main).
4. Leave the build settings from netlify.toml in place: build command `node prepare-discovery.cjs`, publish directory `discovery-public`, functions directory `discovery-functions`. No environment variables, paid products, or manual coding are needed.
5. Deploy. When published, copy its HTTPS address ending in .netlify.app. This address opens a simple discovery-service page, not the app. Your original GitHub Pages URL is still the app.
6. Go back to the GitHub Pages FlickDrop site. Tap Find nearby devices and enter that Netlify address in Discovery settings. Tap **Save and find devices**. This enables discovery on this device.
7. In Discovery settings, enter the same address and tap **Download site setup file**. Upload the resulting discovery.json to GitHub beside index.html, then commit. Other people visiting your website can now find devices without entering the address.
8. Wait for Pages to deploy again. Refresh your app on each device.

## Use nearby discovery

- Connect the devices to the same trusted Wi-Fi network, open FlickDrop, then tap Find nearby devices.
- Optionally tick Open nearby mode automatically next time on each device.
- Tap the intended device name and accept the connection request there.
- Compare the eight-digit verification codes on both screens and tap Codes match on both.
- Choose photos or files and swipe/flick the file card up or right (or tap Send). Accept on the receiver. Save the received files before leaving the page.
- Nearby mode pauses after five minutes to conserve the free service allowance. Tap Try again if needed.

## Server-free QR pairing

If discovery is offline, you can tap the back arrow and use Show QR and Scan QR instead. On the second device a reply QR will appear; scan it using the first device. QR mode does not contact the discovery service. After the app is cached, QR pairing can work even on Wi-Fi without internet.

## What to expect

- Nearby discovery matches devices using the same public IPv4 address or IPv6 /64 network. It is not Bluetooth, and it cannot measure physical proximity. A shared public address may include strangers, while VPNs or different IP routes may hide devices on the same Wi-Fi. Only accept someone you recognize. Compare the verification codes in person.
- Keep the app visible on both devices. Mobile operating systems may suspend transfers in the background.
- Direct WebRTC uses host candidates only. No STUN, TURN, file-upload endpoint or file relay is configured. Some guest networks, local network restrictions or private Wi-Fi configurations can block direct pairing. Use trusted Wi-Fi; QR mode is the fallback if discovery fails.
- File size limit: 100 MiB per file. The app supports arbitrary file types; files are held in browser memory until saved.
- Nearby mode needs internet access and a working free Netlify deployment. It exchanges network and connection metadata; the provider may log requests. Idle devices stop appearing after 25 seconds. Temporary signalling data can remain until room activity or scheduled cleanup. Discovery may pause if the free hosting allowance is exhausted. QR pairing and file transfers do not depend on Netlify once connected.
- Browser support is intended for current Safari on iPhone/iPad, Chrome on Android, and recent desktop browsers. Your browser must support WebRTC data channels, secure context, camera access for QR scanning, and file downloads.

## Verification

Local automated checks passed for both Chromium and WebKit: discovery, declining a request, accepting and comparing codes, direct two-way transfers with byte checks, QR pairing, flick gesture, multiple files, cancellation and retry, and cached offline reload. Networking tests used a local WebRTC test bridge and a simulated Netlify store, not a deployed Netlify service or physical mobile devices. The deployment and real-device check still need to be done.
