# Data and pretrained models used by the flood model

Every dataset and every set of pretrained weights the pipeline uses, where it comes from, and its licence.
Rule: **nothing is used before it is listed here**, and nothing whose licence forbids this use.
(This list goes into the website README under rule 7.2 when the pipeline moves over.)

## Datasets

| What | Where from | Licence | Used for |
|---|---|---|---|
| **Sen1Floods11, hand-labelled part** (`S1Hand`, `LabelHand`, `JRCWaterHand`, official splits) | Public bucket `gs://sen1floods11/v1.1/` (HTTPS: https://storage.googleapis.com/sen1floods11/). Paper: Bonafilia et al., CVPR Workshops 2020. Repo: https://github.com/cloudtostreet/Sen1Floods11 | CC BY 4.0 (as listed by EOTDL and TorchGeo; the GitHub repo itself has no licence file). Credit: Cloud to Street | Training (train split), choosing settings (valid split), final report (test and Bolivia splits) |
| **Sen1Floods11, weakly-labelled part** (`S1Weak`, `S1OtsuLabelWeak`, `S2IndexLabelWeak`) | Same bucket: `v1.1/data/flood_events/WeaklyLabeled/` | CC BY 4.0 (same dataset) | Step C: pre-training before the hand labels |
| **Sentinel-1 RTC** (radar for Feni and the live service) | Microsoft Planetary Computer, collection `sentinel-1-rtc`: https://planetarycomputer.microsoft.com/dataset/sentinel-1-rtc | Copernicus Sentinel data (free and open); the RTC product on Planetary Computer is CC BY 4.0 | Running the model on real places (`scenes.py`, `event.py`) |
| **UNOSAT flood map FL20240825BGD** (Feni) | https://unosat.org/products/ (Bangladesh, August 2024) | As stated with the product (CC BY-SA noted in GUIDE.md) | Final agreement check only, never for training or tuning |
| **UNOSAT flood maps TC20240502BGD** (Sylhet 2024), **FL20220525BGD** (Sylhet / Rangpur 2022), **FL20210729BGD** (Chattogram 2021) | https://unosat.org/products/ and HDX (https://data.humdata.org) | CC BY-SA (as stated with the products) | Sylhet 2024: validation (choosing settings). Others: the abandoned fine-tuning and extra per-event checks. Nothing within 10 km of Feni |
| **Copernicus EMS Global Flood Monitoring (GFM)**: `reference_water_mask` (monthly normal water), `ensemble_flood_extent`, `exclusion_mask` | EODC STAC https://stac.eodc.eu/api/v1, collection `GFM` (no account) | Free and open Copernicus EMS data; terms: https://global-flood.emergency.copernicus.eu/terms-of-service/ . Credit: Copernicus Emergency Management Service, © European Union | Normal water removed from the main flood map; comparison on Feni |
| **Sentinel-2 L2A** | Microsoft Planetary Computer, `sentinel-2-l2a` | Copernicus Sentinel data terms (free and open) | Input to the main flood model |
| **Copernicus DEM GLO-30** | Microsoft Planetary Computer, `cop-dem-glo-30` | Copernicus DEM licence (free; © DLR e.V. 2010-2014 and © Airbus Defence and Space GmbH 2014-2018, provided under COPERNICUS by the EU and ESA) | Input to the main flood model |

## Pretrained weights

| What | Where from | Licence | Used for |
|---|---|---|---|
| **ResNet34 / ResNet50, ImageNet** (encoders in segmentation-models-pytorch) | Downloaded by segmentation-models-pytorch (`smp-hub` on Hugging Face, originally torchvision): https://github.com/qubvel-org/segmentation_models.pytorch | Code MIT; torchvision weights BSD-3-Clause. (ImageNet weights are widely used for research and products; noted here for completeness.) | Starting point for the U-Net encoders |
| **timm ConvNeXt-Tiny (`convnext_tiny.fb_in22k_ft_in1k`)**, ImageNet-22k → 1k | https://huggingface.co/timm/convnext_tiny.fb_in22k_ft_in1k (through `smp` encoder `tu-convnext_tiny.fb_in22k_ft_in1k`) | Apache 2.0 (model card and Hugging Face licence tag) | Step D.1: stronger modern CNN encoder |
| **timm EfficientNetV2-S (`tf_efficientnetv2_s.in21k_ft_in1k`)**, ImageNet-21k → 1k | https://huggingface.co/timm/tf_efficientnetv2_s.in21k_ft_in1k (through `smp` encoder `tu-tf_efficientnetv2_s.in21k_ft_in1k`) | Apache 2.0 (model card and Hugging Face licence tag) | Step D.1: stronger EfficientNet encoder |
| **TerraMind-base-Flood** (IBM / ESA; TerraMind 1.0 base fine-tuned on ImpactMesh-Flood), used as published | https://huggingface.co/ibm-esa-geospatial/TerraMind-base-Flood (file `TerraMind_v1_base_ImpactMesh_flood.pt`, SHA-256 checked against Hugging Face) | Apache 2.0 | **The main flood model** (`external/ibm_model.py`) |
| **ImpactMesh** data loader code (normalisation statistics) | https://github.com/IBM/ImpactMesh | see repo; ImpactMesh dataset CC BY 4.0 | Preparing inputs for TerraMind-base-Flood exactly as it was trained |
| **TerraMind 1.0** (IBM / ESA Φ-lab / Jülich), base and small | https://huggingface.co/ibm-esa-geospatial/TerraMind-1.0-base (and `-small`, `-tiny`); fine-tuning library TerraTorch https://github.com/IBM/terratorch | Apache 2.0 (model card and Hugging Face licence tag) | Step D.2: Earth-observation foundation model; pretrained on Sentinel-1 GRD and RTC among other inputs |
