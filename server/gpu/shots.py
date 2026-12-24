# Runs on a Kaggle GPU. Places the product from a photo into new scenes, one image per job in jobs.json.
import glob, json, os, subprocess

# Kaggle's torchao is too old for peft, and nothing here needs it.
subprocess.run('pip uninstall -y -q torchao; pip install -q -U diffusers bitsandbytes peft', shell=True, check=True)
os.environ['HF_HOME'] = '/tmp/hf'  # the model is larger than the working folder

import torch
from diffusers import PipelineQuantizationConfig, QwenImageEditPlusPipeline
from PIL import Image

inputs = os.path.dirname(glob.glob('/kaggle/input/**/jobs.json', recursive=True)[0])
jobs = json.load(open(os.path.join(inputs, 'jobs.json')))

# 4-bit weights, so the 20B model fits two 16 GB T4s.
quantize = PipelineQuantizationConfig(
    quant_backend='bitsandbytes_4bit',
    quant_kwargs={'load_in_4bit': True, 'bnb_4bit_quant_type': 'nf4', 'bnb_4bit_compute_dtype': torch.bfloat16},
    components_to_quantize=['transformer', 'text_encoder'],
)
pipe = QwenImageEditPlusPipeline.from_pretrained('Qwen/Qwen-Image-Edit-2511', torch_dtype=torch.bfloat16, quantization_config=quantize,
                                                 device_map='balanced')  # the parts are split over Kaggle's two T4s
pipe.load_lora_weights('lightx2v/Qwen-Image-Edit-2511-Lightning', weight_name='Qwen-Image-Edit-2511-Lightning-8steps-V1.0-bf16.safetensors')

for job in jobs:
    photo = Image.open(os.path.join(inputs, job['photo'])).convert('RGB')
    image = pipe(image=[photo], prompt=job['prompt'], negative_prompt=' ', true_cfg_scale=1.0, num_inference_steps=8,
                 height=1344, width=768, generator=torch.manual_seed(job.get('seed', 0))).images[0]
    image.save(os.path.join('/kaggle/working', job['output']))
    print('made', job['output'], flush=True)
