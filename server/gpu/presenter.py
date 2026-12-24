# Runs on a Kaggle GPU. Makes one talking presenter video per job in jobs.json, using the LeapTalk app's own code.
import glob, json, os, shutil, subprocess, sys

inputs = os.path.dirname(glob.glob('/kaggle/input/**/jobs.json', recursive=True)[0])
jobs = json.load(open(os.path.join(inputs, 'jobs.json')))

sh = lambda command: subprocess.run(command, shell=True, check=True)
sh('git clone --depth 1 https://huggingface.co/spaces/hugging-apps/leaptalk-talking-head app')
sh('pip install -q -r app/requirements.txt spaces gradio')
# The T4 has no fast bfloat16, so the app runs in float16.
sh("sed -i 's/^DTYPE = torch.bfloat16/DTYPE = torch.float16/' app/app.py")

os.chdir('app')
sys.path.insert(0, '.')
import app

for job in jobs:
    video, report = app.generate(
        os.path.join(inputs, job['portrait']), os.path.join(inputs, job['audio']),
        max_seconds=job['seconds'], seed=job['seed'], progress=lambda *args, **kwargs: None,
    )
    shutil.copy(video, os.path.join('/kaggle/working', job['output']))
    print(job['output'], report, flush=True)
