-- BeamPhone :: scripts/beamphone/modScript.lua
--
-- Without this, the beamphone_musicScanner extension would be unloaded every
-- time the player changes level/map (garage <-> career <-> freeroam etc), which
-- would break the phone and the "music keeps playing after closing the phone"
-- requirement. This registers it as a manually-managed, persistent extension.

setExtensionUnloadMode("beamphone_musicScanner", "manual")
setExtensionUnloadMode("beamphone_rides", "manual")
setExtensionUnloadMode("beamphone_world", "manual")
setExtensionUnloadMode("beamphone_passenger", "manual")
loadManualUnloadExtensions()
