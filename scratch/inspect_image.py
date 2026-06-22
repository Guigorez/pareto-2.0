import os
from PIL import Image

image_path = r"c:\Users\MatheusSampaio\Documents\Pareto 2.0\novoon_logo preto (1).png"

if os.path.exists(image_path):
    img = Image.open(image_path)
    print(f"Image format: {img.format}")
    print(f"Image size: {img.size}")
    print(f"Image mode: {img.mode}")
    
    # Get bounding box of non-zero (non-transparent) pixels
    if img.mode in ('RGBA', 'LA') or (img.mode == 'P' and 'transparency' in img.info):
        bbox = img.getbbox()
        if bbox:
            print(f"Non-transparent bounding box: {bbox}")
            w, h = img.size
            bx1, by1, bx2, by2 = bbox
            print(f"Empty left margin: {bx1}px")
            print(f"Empty right margin: {w - bx2}px")
            print(f"Empty top margin: {by1}px")
            print(f"Empty bottom margin: {h - by2}px")
            
            cropped_img = img.crop(bbox)
            cropped_path = r"c:\Users\MatheusSampaio\Documents\Pareto 2.0\frontend\public\images\novoon_logo_preto_cropped.png"
            cropped_img.save(cropped_path)
            print(f"Saved cropped image to {cropped_path} with size {cropped_img.size}")
        else:
            print("Image is entirely transparent or has no transparency channel bbox.")
    else:
        print("Image doesn't have transparency channel (mode is not RGBA). Saving directly.")
        cropped_path = r"c:\Users\MatheusSampaio\Documents\Pareto 2.0\frontend\public\images\novoon_logo_preto_cropped.png"
        img.save(cropped_path)
else:
    print("File does not exist.")
