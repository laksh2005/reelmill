# Reads text from stdin and writes speech as a wav file, on this computer, with the Kokoro voice model.
import sys
import numpy as np
import soundfile
from kokoro import KPipeline

VOICE = 'am_michael'  # one fixed voice, so every reel and ad sounds the same
SPEED = 1.08

pipeline = KPipeline(lang_code='a', repo_id='hexgrad/Kokoro-82M')
text = sys.stdin.read()
audio = np.concatenate([chunk.audio.numpy() for chunk in pipeline(text, voice=VOICE, speed=SPEED)])
soundfile.write(sys.argv[1], audio, 24000)
