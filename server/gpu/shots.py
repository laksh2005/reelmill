# Runs on a Kaggle GPU. Places the product from a photo into new scenes, one image per job in jobs.json.
import glob, json, math, os, subprocess, sys

# Kaggle runs this file as a notebook, so the phase comes from the environment, not the command line.
PHASE = os.environ.get('PHASE')
SELF = '/kaggle/src/script.py'
if PHASE is None:
        subprocess.run('pip install -q -U diffusers bitsandbytes', shell=True, check=True)
    # The 16 GB T4 cannot hold both halves of the 20B model, even in 4 bits. Each half runs in its own process,
    # so all of its memory is freed before the next one starts.
    for phase in ['read', 'draw']:
        subprocess.run([sys.executable, SELF], env={**os.environ, 'PHASE': phase}, check=True)
    sys.exit()
os.environ['HF_HOME'] = '/tmp/hf'  # the model is larger than the working folder
os.environ['PYTORCH_CUDA_ALLOC_CONF'] = 'expandable_segments:True'  # the model leaves little room on the T4

import torch
from diffusers import PipelineQuantizationConfig, QwenImageEditPlusPipeline
from diffusers.pipelines.qwenimage import pipeline_qwenimage_edit_plus
from PIL import Image

MODEL = 'Qwen/Qwen-Image-Edit-2511'
inputs = os.path.dirname(glob.glob('/kaggle/input/**/jobs.json', recursive=True)[0])
jobs = json.load(open(os.path.join(inputs, 'jobs.json')))

def four_bit(part):
    return PipelineQuantizationConfig(
        quant_backend='bitsandbytes_4bit',
        quant_kwargs={'load_in_4bit': True, 'bnb_4bit_quant_type': 'nf4', 'bnb_4bit_compute_dtype': torch.bfloat16},
        components_to_quantize=[part],
    )

def condition_size(image, area=384 * 384):  # the same size the pipeline itself uses
    ratio = image.width / image.height
    width = math.sqrt(area * ratio)
    return round(width / 32) * 32, round(width / ratio / 32) * 32

SAVED = '/tmp/prompts.pt'

if PHASE == 'read':  # the text half reads every prompt and photo
    encoder = QwenImageEditPlusPipeline.from_pretrained(MODEL, transformer=None, vae=None, torch_dtype=torch.bfloat16, quantization_config=four_bit('text_encoder'))
    saved = []
    for job in jobs:
        photo = Image.open(os.path.join(inputs, job['photo'])).convert('RGB')
        with torch.inference_mode():
            embeds, mask = encoder.encode_prompt(image=[photo.resize(condition_size(photo))], prompt=job['prompt'], device='cuda')
        saved.append((embeds.cpu(), None if mask is None else mask.cpu()))  # no mask means nothing is padded
    torch.save(saved, SAVED)

if PHASE == 'draw':  # the image half draws them
    # The T4 has no memory-efficient attention for this model, so the reference photo and the result stay small.
    pipeline_qwenimage_edit_plus.VAE_IMAGE_SIZE = 640 * 640
    pipe = QwenImageEditPlusPipeline.from_pretrained(MODEL, text_encoder=None, torch_dtype=torch.bfloat16, quantization_config=four_bit('transformer'))
    pipe.vae.to('cuda')
    pipe.vae.enable_tiling()  # whole photos do not fit next to the model
    for job, (embeds, mask) in zip(jobs, torch.load(SAVED)):
        photo = Image.open(os.path.join(inputs, job['photo'])).convert('RGB')
        with torch.inference_mode():
            image = pipe(image=[photo], prompt_embeds=embeds.to('cuda'), prompt_embeds_mask=None if mask is None else mask.to('cuda'),
                         true_cfg_scale=1.0, num_inference_steps=16, height=1024, width=576,
                         generator=torch.manual_seed(job.get('seed', 0))).images[0]
        image.save(os.path.join('/kaggle/working', job['output']))
        print('made', job['output'], flush=True)
