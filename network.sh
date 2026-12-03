#!/usr/bin/env bash

case "${1:-}" in
  noise)
    exec sudo tc qdisc add dev lo root netem delay 60ms loss random 8%
    ;;
  remove)
    exec sudo tc qdisc del dev lo root
    ;;
  *)
    echo "Usage: $0 {noise|remove}" >&2
    exit 2
    ;;
esac
