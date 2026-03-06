FROM apache/spark:3.5.0-python3

# Switch to root user for installation tasks
USER root

# Install Python 3.9
RUN apt-get update && \
    apt-get install -y software-properties-common && \
    add-apt-repository ppa:deadsnakes/ppa && \
    apt-get update && \
    apt-get install -y python3.9 python3.9-dev python3.9-distutils python3.9-venv && \
    update-alternatives --install /usr/bin/python3 python3 /usr/bin/python3.9 1 && \
    update-alternatives --set python3 /usr/bin/python3.9 && \
    curl -sS https://bootstrap.pypa.io/get-pip.py | python3.9

# Verify Python version after installation
RUN python3 --version && which python3

# Set up Lambda environment
ENV LAMBDA_TASK_ROOT=/var/task
ENV LAMBDA_RUNTIME_DIR=/var/runtime
ENV AWS_LAMBDA_RUNTIME_API=3.9
ENV PATH="/var/lang/bin:${PATH}"

# Set Spark environment variables
ENV SPARK_HOME=/opt/spark
ENV JAVA_HOME=/opt/java/openjdk
ENV PATH=$PATH:$SPARK_HOME/bin:$SPARK_HOME/python:$JAVA_HOME/bin
ENV PYTHONPATH=$SPARK_HOME/python:$SPARK_HOME/python/lib/py4j-0.10.9.7-src.zip:$PYTHONPATH
ENV PYSPARK_PYTHON=/usr/bin/python3.9
ENV PYSPARK_DRIVER_PYTHON=/usr/bin/python3.9
ENV SPARK_LOCAL_IP=127.0.0.1
ENV SPARK_LOCAL_HOSTNAME=localhost

# Create necessary directories with proper permissions
RUN mkdir -p ${LAMBDA_TASK_ROOT} && \
    mkdir -p ${LAMBDA_RUNTIME_DIR} && \
    chmod 755 ${LAMBDA_TASK_ROOT} && \
    chmod 755 ${LAMBDA_RUNTIME_DIR}

# Install system dependencies
RUN apt-get update && \
    apt-get install -y wget curl && \
    rm -rf /var/lib/apt/lists/*

# Install AWS Hadoop dependencies
RUN wget https://repo1.maven.org/maven2/org/apache/hadoop/hadoop-aws/3.3.4/hadoop-aws-3.3.4.jar -P ${SPARK_HOME}/jars/ && \
    wget https://repo1.maven.org/maven2/com/amazonaws/aws-java-sdk-bundle/1.11.1026/aws-java-sdk-bundle-1.11.1026.jar -P ${SPARK_HOME}/jars/

# Copy and install requirements
COPY spark-lambda/requirements.txt ${LAMBDA_TASK_ROOT}/
WORKDIR ${LAMBDA_TASK_ROOT}

# Update pip and install packages with retry logic
RUN python3.9 -m pip install --upgrade pip && \
    python3.9 -m pip config set global.timeout 1000 && \
    for i in {1..3}; do \
        python3.9 -m pip install --trusted-host pypi.org \
                    --trusted-host files.pythonhosted.org \
                    --default-timeout=100 \
                    -r requirements.txt && break || sleep 15; \
    done

# Copy application code
COPY spark-lambda/src/obfuscated_app.py ${LAMBDA_TASK_ROOT}/
COPY spark-lambda/src/pyarmor_runtime_000000 ${LAMBDA_TASK_ROOT}/pyarmor_runtime_000000
COPY spark-lambda/src/spark-class ${SPARK_HOME}/bin/
RUN chmod 755 ${SPARK_HOME}/bin/spark-class

# Verify Python version
RUN python3 --version

# Add Lambda Runtime Interface Emulator
ADD https://github.com/aws/aws-lambda-runtime-interface-emulator/releases/latest/download/aws-lambda-rie /usr/bin/aws-lambda-rie
RUN chmod 755 /usr/bin/aws-lambda-rie

# Copy Lambda entry point script
COPY spark-lambda/entry.sh /
RUN chmod 755 /entry.sh

# Make sure all files have proper permissions
RUN chown -R root:root ${LAMBDA_TASK_ROOT} && \
    chmod -R 755 ${LAMBDA_TASK_ROOT}

ENTRYPOINT [ "/entry.sh" ]
CMD [ "obfuscated_app.lambda_handler" ]
