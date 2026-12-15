# PocketBase has no official image, so build from the pinned release binary.
#
# The release zip is fetched with ADD rather than wget in a RUN step: the
# builder downloads it, so no package install is needed (busybox already has
# unzip and wget, and the base image ships the CA bundle), and the build works
# wherever the builder can reach GitHub, including sandboxes whose RUN steps
# have no network.
FROM alpine:3.25 AS fetch

ARG PB_VERSION=0.40.3
ARG TARGETARCH

ADD https://github.com/pocketbase/pocketbase/releases/download/v${PB_VERSION}/pocketbase_${PB_VERSION}_linux_${TARGETARCH}.zip /tmp/pb.zip
RUN unzip -q /tmp/pb.zip pocketbase -d /pb/

FROM alpine:3.25

COPY --from=fetch /pb/pocketbase /pb/pocketbase

WORKDIR /pb
EXPOSE 8090

HEALTHCHECK --interval=10s --timeout=3s --start-period=5s --retries=5 \
  CMD wget -qO- http://127.0.0.1:8090/api/health || exit 1

# `superuser upsert` is idempotent, so the admin credentials come from the
# environment on every boot rather than being baked into the data directory.
ENTRYPOINT ["/bin/sh", "-c", "\
  ./pocketbase superuser upsert \"$POCKETBASE_ADMIN_EMAIL\" \"$POCKETBASE_ADMIN_PASSWORD\" && \
  exec ./pocketbase serve --http=0.0.0.0:8090"]
