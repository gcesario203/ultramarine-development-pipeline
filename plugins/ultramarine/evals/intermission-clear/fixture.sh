#!/usr/bin/env bash
# No map: the direct route must not need one.
source "$(dirname "$0")/../_lib/repo.sh"
shop; reset_link; commit
