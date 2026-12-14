#!/usr/bin/env bash
# Starts a four-validator Hyperledger Besu QBFT network in Docker containers.
# Node 1 exposes JSON-RPC on http://127.0.0.1:8545.
set -euo pipefail

IMAGE="${BESU_IMAGE:-hyperledger/besu:latest}"
DIR="$(cd "$(dirname "$0")" && pwd)"
WORK="$DIR/generated"
rm -rf "$WORK"
mkdir -p "$WORK"

# 1. Generate genesis file and validator keys.
docker rm -f besu-gen >/dev/null 2>&1 || true
docker run --name besu-gen -v "$DIR":/cfg --entrypoint sh "$IMAGE" -c '
  ls -la /tmp /opt/besu
  /opt/besu/bin/besu operator generate-blockchain-config \
    --config-file=/cfg/qbft-config.json --to=/tmp/netfiles --private-key-file-name=key
  ls -R /tmp/netfiles | head -n 30'
docker cp besu-gen:/tmp/netfiles "$WORK/files"
docker rm besu-gen >/dev/null
sudo chmod -R a+rwX "$WORK"

docker network create --subnet=172.28.0.0/24 besu-net >/dev/null 2>&1 || true

# 2. Start the four validators.
i=0
BOOTNODE=""
for keydir in "$WORK"/files/keys/*/; do
  i=$((i + 1))
  ip="172.28.0.1$i"
  pub=$(tr -d '\n' < "$keydir/key.pub" | sed 's/^0x//')
  ports=()
  if [ "$i" -eq 1 ]; then
    ports=(-p 8545:8545)
    BOOTNODE="enode://${pub}@172.28.0.11:30303"
  fi
  boot=()
  if [ "$i" -gt 1 ]; then boot=(--bootnodes="$BOOTNODE"); fi
  docker run -d --name "besu$i" --network besu-net --ip "$ip" "${ports[@]}" \
    -v "$WORK/files/genesis.json":/genesis.json \
    -v "$keydir":/keys \
    "$IMAGE" \
    --genesis-file=/genesis.json \
    --node-private-key-file=/keys/key \
    --data-path=/opt/besu/database \
    --p2p-host="$ip" \
    --rpc-http-enabled --rpc-http-host=0.0.0.0 \
    --rpc-http-api=ETH,NET,WEB3,QBFT \
    --host-allowlist="*" --rpc-http-cors-origins="all" \
    --rpc-http-max-active-connections=1000 \
    --min-gas-price=0 "${boot[@]}"
done

# 3. Wait until the network is producing blocks.
rpc() {
  curl -s -X POST -H 'content-type: application/json' \
    --data "{\"jsonrpc\":\"2.0\",\"method\":\"$1\",\"params\":$2,\"id\":1}" http://127.0.0.1:8545
}
for t in $(seq 1 90); do
  out=$(rpc eth_blockNumber '[]' || true)
  n=$(echo "$out" | sed -n 's/.*"result":"\(0x[0-9a-f]*\)".*/\1/p')
  if [ -n "$n" ] && [ $((n)) -ge 3 ]; then
    echo "Network is producing blocks (block $((n)))."
    echo "Peers:      $(rpc net_peerCount '[]')"
    echo "Validators: $(rpc qbft_getValidatorsByBlockNumber '["latest"]')"
    exit 0
  fi
  sleep 2
done
echo "Besu network did not start in time" >&2
docker logs besu1 | tail -n 40 >&2 || true
exit 1
