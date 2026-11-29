# The model server's image: the local models' runtime on Python 3.14, the
# harness, and the pinned weights. `docs/architecture/sandbox/README.md` gives
# why the models run in a process of their own. Built from the repository's
# root, since the harness is copied in.
FROM python:3.14.9-slim@sha256:35caba83af2fe6da9a5d922f9b0156f21d1246a48278c58a08bd253303ba42e8
RUN useradd --create-home --uid 10001 models
COPY images/models/requirements.txt /tmp/requirements.txt
# by hash: a version names the source, and the hash the wheel installed
RUN pip install --no-cache-dir --require-hashes --only-binary :all: -r /tmp/requirements.txt \
    && rm /tmp/requirements.txt
# the source alone: installing the package would fetch its build backend unhashed
COPY packages/harness/src/climb_harness /opt/harness/climb_harness
ENV PYTHONPATH=/opt/harness
USER models
# the download, then the check against the pins: a snapshot hashing otherwise
# raises, and the build stops
RUN python -c "from pathlib import Path; from climb_harness.local import LocalModels; LocalModels(Path('/home/models/cache'))"
# the weights are built in, and a run reaches no hub
ENV HF_HUB_OFFLINE=1
EXPOSE 8765
CMD ["python", "-m", "climb_harness.local", "/home/models/cache", "8765", "0.0.0.0"]
