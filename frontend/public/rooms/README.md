# Room background images

The app loads one image per room by **room id**: `/rooms/{room_id}.webp`.

| Room id      | Room name        |
|-------------|------------------|
| clearing_1  | Mossy Clearing   |
| clearing_2  | Fern Hollow      |
| clearing_3  | Twilight Grove   |
| clearing_4  | Stone Circle     |
| clearing_5  | Deep Shade       |
| clearing_6  | Bramble Edge     |
| clearing_7  | Elder Boughhall  |
| clearing_8  | Veilwood         |
| clearing_9  | Dimwater Reach   |

**Don't edit the `.webp` files by hand.** The full-size PNG masters live in `art/rooms/` at the repo root.
To add or replace a room image, drop `clearing_N.png` there (3:2 aspect, e.g. 1536×1024, matches the scene) and run from the repo root:

```bash
uv run --no-project --with pillow python scripts/convert_room_images.py
```

That writes `clearing_N.webp` here (~150–200 KB instead of ~2.5 MB). If a room has no image, the scene falls back to `/clearing-bg.svg`.
