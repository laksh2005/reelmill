# Runs on a Kaggle GPU. Makes one talking presenter video per job in jobs.json, using the LeapTalk app's own code.
import glob, json, os, shutil, subprocess, sys

inputs = os.path.dirname(glob.glob('/kaggle/input/**/jobs.json', recursive=True)[0])
jobs = json.load(open(os.path.join(inputs, 'jobs.json')))

sh = lambda command: subprocess.run(command, shell=True, check=True)
sh('git clone --depth 1 https://huggingface.co/spaces/hugging-apps/leaptalk-talking-head /tmp/app')
# Kaggle's torchao is too old for peft, and nothing here needs it.
sh('pip uninstall -y -q torchao; pip install -q -r /tmp/app/requirements.txt spaces gradio')
# The T4 has no fast bfloat16, so the app runs in float16.
sh("sed -i 's/^DTYPE = torch.bfloat16/DTYPE = torch.float16/' /tmp/app/app.py")

os.chdir('/tmp/app')
sys.path.insert(0, '.')
import app

# Newer transformers no longer return the per-layer outputs from this custom audio encoder, so they are recorded here.
encoder = app.pipeline.audio_encoder
layer_outputs = []
for layer in encoder.encoder.layers:
    layer.register_forward_hook(lambda module, args, output: layer_outputs.append(output[0] if isinstance(output, tuple) else output))
encode = encoder.forward
def encode_with_layers(*args, **kwargs):
    layer_outputs.clear()
    result = encode(*args, **kwargs)
    if result.hidden_states is None:
        result.hidden_states = (None, *layer_outputs)  # the app skips the first entry
    return result
encoder.forward = encode_with_layers

for job in jobs:
    video, report = app.generate(
        os.path.join(inputs, job['portrait']), os.path.join(inputs, job['audio']),
        max_seconds=job['seconds'], seed=job['seed'], progress=lambda *args, **kwargs: None,
    )
    shutil.copy(video, os.path.join('/kaggle/working', job['output']))
    print(job['output'], report, flush=True)
