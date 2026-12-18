---
type: dataset
title: Transit Stops
description: Sample bus stop coordinates for sorane open-data demo.
resource: https://example.pages.dev/datasets/transit-stops
license: CC-BY-4.0
profile: sorane-okf/0.3
identifier: "https://example.pages.dev/datasets/transit-stops"
language: ja
theme: TRAN
inSeries: transit-network
applicableLegislation: EU-HVD
hvdCategory: mobility
publisher:
  name: Example Transit Authority
  url: https://example.pages.dev
distributions:
  - title: Stops CSV
    format: csv
    accessURL: static/stops.csv
tags: [open-data, transit]
---

This page lists downloadable resources for the transit stop dataset.

## Schema

| Column | Type | Required | Description |
|--------|------|----------|-------------|
| `stop_id` | string | yes | Unique stop identifier |
| `name` | string | yes | Stop label |
| `lat` | number | yes | WGS84 latitude |
| `lon` | number | yes | WGS84 longitude |
