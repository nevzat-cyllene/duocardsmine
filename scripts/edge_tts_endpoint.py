"""Microsoft moved Edge Read Aloud off speech.platform.bing.com (403 everywhere).

Point edge-tts at api.msedgeservices.com while keeping the legacy Sec-MS-GEC.
See: https://github.com/rany2/edge-tts/issues/490
"""
from __future__ import annotations

import edge_tts.communicate as communicate
import edge_tts.constants as constants
from edge_tts.constants import TRUSTED_CLIENT_TOKEN

NEW_BASE = "api.msedgeservices.com/tts/cognitiveservices"
NEW_WSS = (
    "wss://api.msedgeservices.com/tts/cognitiveservices/websocket/v1"
    f"?Ocp-Apim-Subscription-Key={TRUSTED_CLIENT_TOKEN}"
)
NEW_VOICES = (
    "https://api.msedgeservices.com/tts/cognitiveservices/voices/list"
    f"?Ocp-Apim-Subscription-Key={TRUSTED_CLIENT_TOKEN}"
)


def apply_edge_tts_endpoint_fix() -> str:
    """Monkey-patch edge-tts URLs. Safe to call more than once."""
    constants.BASE_URL = NEW_BASE
    constants.WSS_URL = NEW_WSS
    if hasattr(constants, "VOICE_LIST"):
        constants.VOICE_LIST = NEW_VOICES
    communicate.WSS_URL = NEW_WSS
    if hasattr(communicate, "VOICE_LIST"):
        communicate.VOICE_LIST = NEW_VOICES
    return NEW_WSS
