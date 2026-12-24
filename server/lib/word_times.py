"""Prints when each word of the narration (stdin) is spoken in the given audio file, as JSON."""
import json
import re
import sys
from difflib import SequenceMatcher

from faster_whisper import WhisperModel


def plain(word):
    return re.sub(r"\W", "", word).lower()


def match(script, heard):
    """Gives script words the times of the words heard, sharing gaps out evenly where the two differ."""
    times = [None] * len(script)
    matcher = SequenceMatcher(None, [plain(word) for word in script], [plain(word["text"]) for word in heard], autojunk=False)
    for block in matcher.get_matching_blocks():
        for i in range(block.size):
            times[block.a + i] = (heard[block.b + i]["start"], heard[block.b + i]["end"])

    index = 0
    while index < len(script):
        if times[index]:
            index += 1
            continue
        last = index
        while last < len(script) and not times[last]:
            last += 1
        start = times[index - 1][1] if index else 0
        end = times[last][0] if last < len(script) else heard[-1]["end"]
        step = max(end - start, 0) / (last - index)
        for i in range(index, last):
            times[i] = (start + step * (i - index), start + step * (i - index + 1))
        index = last
    return [{"text": word, "start": round(start, 3), "end": round(end, 3)} for word, (start, end) in zip(script, times)]


if __name__ == "__main__":
    narration = sys.stdin.buffer.read().decode("utf-8")
    model = WhisperModel("base.en", device="cpu", compute_type="int8")
    segments, _ = model.transcribe(sys.argv[1], word_timestamps=True, initial_prompt=narration)
    heard = [{"text": word.word, "start": float(word.start), "end": float(word.end)} for segment in segments for word in segment.words]
    if not heard:
        sys.exit("No speech was found in the audio")
    print(json.dumps(match(narration.split(), heard)))
