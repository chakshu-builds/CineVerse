CINEVERSE full-length HLS streams

Extract this folder to cineverse-web/public/streams/ so URLs are /streams/doomsday/master.m3u8, /streams/ramayana/master.m3u8 and /streams/kalki/master.m3u8.

Each stream includes a source-resolution stream-copy variant (original H264/AAC quality) and a re-encoded 480p variant. Audio is preserved; initial playback should be muted. Doomsday max 1080p; others max 720p. Kalki is a movie scene, not a trailer. No 4K upscale.

Install hls.js. Use native HLS where supported and Hls.js elsewhere. Only attach the selected title; destroy old Hls instance, stop downloads and reset currentTime when switching. Auto quality by default; expose only levels actually present. For deployment place HLS playlists, initialization files and media segments on an authorized CDN/object store with correct MIME types, byte range support and CORS. Do not publish without verifying usage rights.

Validation: playlists complete, referenced media exist, durations and segment boundaries compared, ffprobe reads each playlist. Browser playback/ABR switching not tested here. Source footage quality limited by supplied files.
