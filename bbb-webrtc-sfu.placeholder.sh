#!/bin/bash

# FT: v2.26.0 + bigbluebutton/bbb-webrtc-sfu#202 (voiceConf in the microphone unpublish event).
# Back to the upstream tag when a release has the PR.
git clone --branch ft/server --depth 1 https://github.com/gustavotrott/bbb-webrtc-sfu bbb-webrtc-sfu
