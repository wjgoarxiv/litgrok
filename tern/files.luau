--!strict
-- Where the LitGrok hooks keep their files. LitGrok in WSL puts this plugin into Tern for Windows with a config.json that
-- names its folder there (bin/tern-windows.mjs); everywhere else there is none, and the home folder tells.

local config: any = nil
pcall(function()
	config = tern.json.decode(tern.fs.read("config.json", 4096))
end)
local given = if type(config) == "table" and type(config.folder) == "string" then config.folder else nil

-- The home folder as the hooks find it (ternFolder in .grok/hooks/tern-files.mjs), where an empty variable is none.
local function home(): string
	for _, name in { "HOME", "USERPROFILE" } do
		local path = tern.getenv(name)
		if path and path ~= "" then
			return path
		end
	end
	return ""
end

local files = { folder = given or home() .. "/.grok/litgrok-tern", wsl = given ~= nil and config.wsl == true }

function files.runs_wsl(program: string?): boolean
	return string.find(string.lower(program or ""), "wsl", 1, true) ~= nil
end

--- Whether a look at the folder is due. A look from Windows starts a WSL that sleeps, so one of these panes must run in it.
function files.reachable(panes: { any }): boolean
	for _, info in if files.wsl then panes else {} do
		if not info.exited and (files.runs_wsl(info.program) or string.sub(info.cwd or "", 1, 1) == "/") then
			return true
		end
	end
	return not files.wsl
end

return files
