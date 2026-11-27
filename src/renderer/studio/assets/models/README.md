# Models

`selfie_segmenter_landscape.tflite` — MediaPipe Selfie Segmenter (landscape, 144×256, float16),
Apache License 2.0, from
https://storage.googleapis.com/mediapipe-models/image_segmenter/selfie_segmenter_landscape/float16/latest/selfie_segmenter_landscape.tflite
(model card: https://storage.googleapis.com/mediapipe-assets/Model%20Card%20MediaPipe%20Selfie%20Segmentation.pdf).

SHA-256 `490e9ea734313e0de10fa0cd9e3c6133e36ea4db2b7a49bde9ef019f72796b8e`, 250,177 bytes,
fetched 2026-11-24. Used by `effects/segmenter.ts` (camera blur and background removal), on this
computer only; no frame leaves it.

`pose_landmarker_lite.task` — MediaPipe Pose Landmarker (lite, float16), Apache License 2.0, from
https://storage.googleapis.com/mediapipe-models/pose_landmarker/pose_landmarker_lite/float16/latest/pose_landmarker_lite.task
(model card: https://storage.googleapis.com/mediapipe-assets/Model%20Card%20BlazePose%20GHUM%203D.pdf).

SHA-256 `59929e1d1ee95287735ddd833b19cf4ac46d29bc7afddbbf6753c459690d574a`, 5,777,746 bytes
(the same file Lampstand ships). Used by `follow/detector.ts` (Follow me: people and their body
landmarks in a camera's picture), loaded only when Follow me is first switched on; on this
computer only, no frame leaves it.
