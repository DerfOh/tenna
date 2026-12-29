// Start-up: runs last.
// Plain script, loaded in order by index.html: everything at the top level is shared with the other files.
if (openShared()) setMid(midView);
render();
