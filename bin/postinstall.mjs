// X41: a global npm install only prints the install line. It sets nothing up by itself:
// no host settings, no plugin registry, no status line. Any failure here still lets npm finish.
try {
  console.log('@litfamily/litgrok is downloaded; nothing is set up yet. Run: litgrok install');
} catch {
  // Printing the line is the whole job; a broken console must not fail the install.
}
