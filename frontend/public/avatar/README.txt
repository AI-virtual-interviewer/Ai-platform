AI Interviewer Avatar Setup
============================

To get the 3D avatar working, download a Ready Player Me avatar:

1. Go to https://readyplayer.me/avatar
2. Create a free half-body avatar (professional/business look)
3. Copy the avatar URL (e.g., https://models.readyplayer.me/YOUR_ID.glb)
4. Download with morphTargets enabled:

   curl -o interviewer.glb "https://models.readyplayer.me/YOUR_ID.glb?morphTargets=ARKit,Oculus+Visemes"

5. Place the downloaded file as: public/avatar/interviewer.glb

The avatar needs these morph targets for lip-sync:
- Oculus Visemes (viseme_aa, viseme_E, etc.)
- eyeBlinkLeft, eyeBlinkRight (for blinking)
- jawOpen (for mouth movement)

Without this file, the app will show a fallback animated circle avatar.
