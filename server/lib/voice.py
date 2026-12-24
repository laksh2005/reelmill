"""Reads text from stdin, writes speech to the given mp3 and prints the timing of every word as JSON."""
import asyncio
import json
import sys

import edge_tts

VOICE = "en-IN-PrabhatNeural"
TICKS_PER_SECOND = 10_000_000


async def main(text, output):
    words = []
    with open(output, "wb") as audio:
        async for chunk in edge_tts.Communicate(text, VOICE, boundary="WordBoundary").stream():
            if chunk["type"] == "audio":
                audio.write(chunk["data"])
            elif chunk["type"] == "WordBoundary":
                start = chunk["offset"] / TICKS_PER_SECOND
                words.append({"text": chunk["text"], "start": start, "end": start + chunk["duration"] / TICKS_PER_SECOND})
    print(json.dumps(words))


asyncio.run(main(sys.stdin.buffer.read().decode("utf-8"), sys.argv[1]))
