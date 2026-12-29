FROM python:3.13-slim
RUN pip install --no-cache-dir --no-deps --only-binary=:all: openai-codex-cli-bin==0.180.0 \
    && python -c "from importlib.metadata import distribution; d=distribution('openai-codex-cli-bin'); p,=[d.locate_file(f) for f in d.files if f.name=='codex']; p.chmod(0o755); import os; os.symlink(p,'/usr/local/bin/assist-codex')" \
    && /usr/local/bin/assist-codex --version
RUN mkdir -p /var/empty /share /data
COPY bridge.py /opt/bridge.py
ENTRYPOINT ["python","-I","-B","/opt/bridge.py"]
