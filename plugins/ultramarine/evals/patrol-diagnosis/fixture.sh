#!/usr/bin/env bash
# Planted bug: the product name is lowercased, the search term is not.
source "$(dirname "$0")/../_lib/repo.sh"
shop
mkdir -p src/catalog
cat > src/catalog/search.mjs <<'JS'
export const findProducts = (products, term) =>
  products.filter((product) => product.name.toLowerCase().includes(term));
JS
commit
