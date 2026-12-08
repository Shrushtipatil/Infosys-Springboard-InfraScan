# InfraScan – AI-Powered Crack & Damage Assessment for Civil Infrastructure

## Overview

InfraScan is an AI-powered infrastructure inspection and damage assessment platform designed to support the identification, analysis, monitoring, and reporting of structural defects.

The platform aims to make infrastructure inspection more systematic by combining image-based damage analysis, defect classification, severity assessment, geospatial visualisation, and inspection reporting.

It focuses on helping infrastructure managers, inspectors, civil engineers, and maintenance teams monitor infrastructure conditions and make informed maintenance decisions.

## Key Features

- **Role-Based Access:** Separate access for administrators, infrastructure managers, inspectors, civil engineers, and maintenance engineers.
- **Asset Management:** Register and manage infrastructure assets.
- **Inspection Management:** Organise inspections, assign inspectors, and track inspection status.
- **Image Upload and Validation:** Upload infrastructure images for damage assessment.
- **AI-Based Damage Analysis:** Support defect identification, classification, localisation, and analysis.
- **Damage Severity Assessment:** Categorise identified damage according to severity.
- **Geospatial Damage Mapping:** Visualise infrastructure assets and reported defects geographically.
- **Inspection Reports:** Generate and review inspection reports.
- **Historical Monitoring:** Support comparisons between inspections to monitor changes over time.

## User Roles

| Role | Responsibilities |
|---|---|
| Administrator | Manage users, access, system activities, and audit logs. |
| Infrastructure Manager | Register assets, assign inspections, and review reports. |
| Infrastructure Inspector | Conduct inspections, upload images, and submit field observations. |
| Civil Engineer | Review defect analysis, assess severity, and approve reports. |
| Maintenance Engineer | Track repair activities and update maintenance work orders. |

## Infrastructure Categories

InfraScan is designed to support inspections across the following infrastructure categories:

1. Reinforced concrete bridges
2. Transportation pavements
3. Vertical concrete structures
4. Tunnels and underground conduits
5. Hydraulic infrastructure

## Defect Categories

The platform considers the following types of infrastructure damage:

- Longitudinal cracks
- Transverse cracks
- Concrete spalling
- Map/alligator cracks
- Potholes
- Corrosion and efflorescence

## Datasets Used

The following datasets have been used as part of the InfraScan project:

| Dataset | Application | Source |
|---|---|---|
| SDNET2018 | Concrete crack and non-crack image data | [SDNET2018](https://digitalcommons.usu.edu/all_datasets/48/) |
| RDD2022 | Road damage detection and classification | [Road Damage Detector – RDD2022](https://github.com/sekilab/RoadDamageDetector) |
| CRACK500 | Pavement crack image data for crack analysis | [CRACK500](https://data.mendeley.com/datasets/wddt4gbttd) |

**Additional datasets referenced for research:**

- [METU / Özgenel Dataset](https://data.mendeley.com/datasets/5y9wdsg2zt/2)
- [CrackForest Dataset](https://github.com/cuilimeng/CrackForest)

These additional datasets are included as references for the project's research and development context; they are not identified as datasets used in the current implementation.

## AI and Computer Vision Approach

The project explores computer vision techniques for infrastructure damage assessment, including:

| Model / Technique | Intended Application |
|---|---|
| ResNet-18 | Image classification |
| YOLOv8 / YOLOv11 | Defect detection and localisation |
| U-Net | Image segmentation |
| EfficientNet-B3 | Image classification comparison |
| Vision Transformer (ViT-B/16) | Image classification comparison |
| Grad-CAM | Model explainability |
| OpenCV | Image preprocessing and image analysis |

The AI workflow is structured around three key questions:

1. **Is damage present?** – Identify whether an image contains visible infrastructure damage.
2. **Where is the damage?** – Localise the defect within the image.
3. **What does the damage look like?** – Analyse the shape and extent of the defect.

The models and techniques listed describe the project's AI approach. Their inclusion does not imply that every model has been trained, integrated, or validated in the current implementation.

## Inspection Workflow

1. **User Login:** Users access the platform according to their assigned roles.
2. **Asset Registration:** Infrastructure assets are added to the system.
3. **Inspection Assignment:** Managers assign inspections to field inspectors.
4. **Image Upload:** Inspectors upload photographs and relevant inspection observations.
5. **Image Validation:** Images undergo quality checks before analysis.
6. **Damage Analysis:** The system processes the images for defect identification and assessment.
7. **Severity Assessment:** Identified damage is categorised according to severity.
8. **Mapping and Reporting:** Results are organised for visualisation and report generation.
9. **Maintenance Follow-up:** Relevant teams review findings and track maintenance activities.

## Technology Stack

The project uses a web-based architecture.

| Layer | Technologies |
|---|---|
| Frontend | React, TypeScript |
| Backend | Express.js |
| AI / Image Processing | Computer vision and image-processing approach |
| Data Visualisation | Dashboard charts and geospatial visualisation |

The technology stack reflects the current application implementation. Additional technologies and infrastructure discussed in the proposed architecture represent potential extensions and should not be interpreted as already deployed components.

## Expected Outcomes

- More organised infrastructure inspection workflows.
- Image-based identification and documentation of visible defects.
- Structured defect classification and severity assessment.
- Improved visual monitoring of infrastructure assets.
- Centralised inspection information and reporting.
- Better support for maintenance planning and engineering review.

## Getting Started

### Prerequisites

- Node.js
- npm
- Git

### Installation

Clone the repository:

```bash
git clone <YOUR_REPOSITORY_URL>
```

Navigate to the project directory:

```bash
cd <YOUR_PROJECT_FOLDER>
```

Install the dependencies:

```bash
npm install
```

Start the development server:

```bash
npm run dev
```

The exact commands may vary depending on the repository's configured scripts.

## Future Scope

Potential future enhancements include:

- Integration and validation of trained AI model checkpoints.
- Improved defect segmentation and measurement.
- Calibrated physical crack measurements.
- Advanced historical defect comparison.
- Integration with spatial databases.
- Automated maintenance recommendations.
- Cloud deployment and scalability improvements.
- Expanded infrastructure datasets and model evaluation.

## Project Information

**Project Name:** InfraScan – AI-Powered Crack & Damage Assessment for Civil Infrastructure

**Project Domain:** Artificial Intelligence, Computer Vision, Infrastructure Monitoring

**Project Context:** Infosys Springboard Virtual Internship 7.0 - Batch 4

---

*InfraScan aims to bring AI-assisted visual inspection and structured infrastructure damage assessment into a unified platform.*
