--!strict
-- The half beside the shells, with work only in Tern for Windows. Tern gives every shell the number of its pane, but WSL
-- hands on only the variables that WSLENV names, and without the number the hooks write nothing.

local files = require("./files")

if files.wsl then
	tern.on("spawn", function(spec: any): any
		if not files.runs_wsl(spec.program) then
			return nil
		end
		local names = spec.env.WSLENV or tern.getenv("WSLENV") or ""
		if string.find(":" .. names .. ":", ":TERN_PANE[:/]") then
			return nil
		end
		spec.env.WSLENV = "TERN_PANE/u" .. (if names == "" then "" else ":" .. names)
		return spec
	end)
end
