# Doltone floral close views

Four matched native 1600 × 1000 local browser renders compare the same standard-quality camera poses before and after the floral changes. The guest compote now has orange gazania, yellow button flowers, a taller pink periwinkle and a trailing stem. At the bridal table, the urn has an irregular silhouette and the lower garland follows the table edge. The selected specimens, palette and season are illustrative event styling.

| Camera | Submitted triangles before | Submitted triangles after | Matched detail |
| --- | ---: | ---: | --- |
| Bridal table, daylight | 1,468,898 | 1,067,662 | [Bridal table](comparison-04-bridal-table-florals.jpg) |
| Guest table, dusk | 2,002,014 | 1,794,621 | [Table setting](comparison-05-table-setting-closeup.jpg) |
| Guest bowl, daylight | 2,002,398 | 1,795,005 | [Guest flowers](comparison-guest-blooms.jpg) |
| Bridal urn, daylight | 1,439,632 | 1,096,198 | [Bridal urn](comparison-urn-blooms.jpg) |

Each paired crop shows the previous arrangement on the left and the revised arrangement on the right. Full-resolution before and after images are in this directory. The matched cameras used the shared runtime renderer and the standard profile. The scene used local source assets and both runs completed without browser errors. Counts are triangles submitted for the sampled frame. The full-application aisle and phone frame timings are recorded separately in the evaluation directory. [Before geometry](before.json) and [after geometry](after.json).

Two periwinkle, two gazania and two stinkkruid specimens share a 1536 × 512 colour and opacity atlas. The 360,484-byte quantized GLB has 6,131 triangles across the six prototypes. The runtime combines the cut stems in metres and batches repeat placements. Each bouquet keeps a small pale rose accent. The 16 runtime tests passed and the standalone production build completed. [Source record](../assets/venue-provenance.json) and [rebuild checks](../artwork-rebuild.json).
