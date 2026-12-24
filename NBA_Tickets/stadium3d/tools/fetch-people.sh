#!/bin/sh
# Downloads the Microsoft Rocketbox avatars and motion clips we use (MIT licence).
# Usage: sh tools/fetch-people.sh <download-dir>
set -e
D=${1:?download dir}
R=https://raw.githubusercontent.com/microsoft/Microsoft-Rocketbox/master
mkdir -p "$D/avatars" "$D/anims"
list() {
  for n in 01 04 06 09 10 12; do echo "Adults/Male_Adult_$n"; done
  for n in 01 03 04 05 08 12; do echo "Adults/Female_Adult_$n"; done
  for n in 02 04; do echo "Professions/Sports_Male_$n"; done
  echo Professions/Business_Male_01
}
list | while read -r a; do
  n=${a##*/}
  curl -sfL "$R/Assets/Avatars/$a/Export/$n.fbx" -o "$D/avatars/$n.fbx"
  # texture files are named after an internal id, so ask the FBX which one it is
  id=$(LC_ALL=C grep -ao '[mf][0-9][0-9][0-9]_body_color' "$D/avatars/$n.fbx" | head -1 | cut -d_ -f1)
  echo "$n $id" >> "$D/avatars/ids.txt"
  for t in body head opacity; do
    curl -sfL "$R/Assets/Avatars/$a/Textures/${id}_${t}_color.tga" -o "$D/avatars/${n}_$t.tga" || rm -f "$D/avatars/${n}_$t.tga"
  done
done
# seated and standing reactions are recorded in place; walking, running and ranting are not
get() { curl -sfL "$R/Assets/Animations/all_animations_max_motextr_$1/$2.max.fbx" -o "$D/anims/$2.fbx" || echo "missing $2"; }
for g in m f; do
  for c in sit_chair_breathe_01 sit_chair_idle_look_around claphands_01 cheer_01 cheer_04 dancing_cool dancing_neutral drink_drinking gestic_listen_deny_01 idle_neutral_01; do get static ${g}_$c; done
  get xy ${g}_walk_neutral_01
  get xy ${g}_run_neutral
  get xyz ${g}_gestic_talk_angry_01
done
