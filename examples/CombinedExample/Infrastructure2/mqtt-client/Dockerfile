# SPDX-FileCopyrightText: 2024 the Eclipse BaSyx Authors
#
# SPDX-License-Identifier: MIT

FROM python:3.16.0a3-slim
ARG HTTP_PROXY
ARG HTTPS_PROXY
RUN pip install paho-mqtt

COPY publisher.py /publisher.py

CMD ["python", "/publisher.py"]