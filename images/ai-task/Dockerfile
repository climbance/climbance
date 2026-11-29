# The AI task image: the submission's interpreter and the libraries an AI
# task's interface allows, and no engine code. `docs/architecture/sandbox/README.md`
# gives why it is an image of its own.
FROM python:3.15.2-slim@sha256:65a65fc7b30b06cb6df4930fd4650697cb23f4c2698ab81fc87e4b031bc36928
COPY requirements.txt /tmp/requirements.txt
# by hash: a version names the source, and the hash the wheel installed
RUN pip install --no-cache-dir --require-hashes --only-binary :all: -r /tmp/requirements.txt \
    && rm /tmp/requirements.txt
