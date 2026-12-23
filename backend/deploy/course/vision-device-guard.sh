#!/usr/bin/env bash
set -eu
marker=$1
shift
reason=''
if [[ ${1:-} == --probe-cuda ]]; then
    shift
    # A running process may hold GPU handles that a new process cannot open.
    # Only a CUDA failure should trigger recovery. Keep import/config errors visible.
    if [[ ! -f $marker ]]; then
        "$1" -c '
import torch
try:
    if not torch.cuda.is_available():
        raise SystemExit(75)
    torch.ones(1, device="cuda:0").item()
except RuntimeError:
    raise SystemExit(75)
' || {
            status=$?
            if (( status != 75 )); then exit "$status"; fi
            reason='CUDA 暂不可用，下次启动会重新检测'
        }
    fi
fi
if [[ ! -f $marker && -z $reason ]]; then
    if "$@"; then
        exit 0
    else
        status=$?
    fi
    if (( status != 128 + $(kill -l BUS) )); then
        exit "$status"
    fi
    date -Is > "$marker"
fi
echo "视觉服务使用 CPU 恢复模式，${reason:-SIGBUS 记录位于 $marker}" >&2
export CUDA_VISIBLE_DEVICES='' BIRD_VISION_DEVICE=cpu BIRD_VISION_ALLOW_PRODUCTION_CPU=true
export BIRD_VISION_SPECIES_PRECISION=fp32 BIRD_VISION_SPECIES_TEXT_BATCH_SIZE=16
exec "$@"
