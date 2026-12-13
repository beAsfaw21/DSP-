# Random Signal Analysis Laboratory

**Interactive Simulation and Real-World Applications of Random Signals**

## Laboratory Structure
- **Live Interactive Web Laboratory** (`src/`): Pure TypeScript deterministic DSP simulation engine (`src/dsp/`), five real-world application models (`src/applications/`), interactive SVG scientific plots, 18-section Investigator workspaces (01–05), cross-investigation synthesis, and Individual + Unified Group Presentation Modes.
- **Google Colab Deliverable** (`deliverables/notebooks/random_signal_analysis.ipynb`): Executable Python/NumPy/SciPy/Matplotlib notebook implementing all five investigations.
- **Streamlit Parity App** (`deliverables/python_lab/app.py`): Python/Streamlit interactive companion script.
- **Technical Report & Presentation** (`deliverables/reports/project_report.md`, `deliverables/presentation/presentation_slides_16.md`).

## Running Verification Tests
```bash
npx --yes tsx --test src/dsp/dsp.test.ts src/applications/models.test.ts
```

## Running Streamlit Companion Locally
```bash
pip install -r deliverables/python_lab/requirements.txt
streamlit run deliverables/python_lab/app.py
```
