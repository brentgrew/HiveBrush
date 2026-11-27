Set WshShell = CreateObject("WScript.Shell")
WshShell.CurrentDirectory = "c:\Users\brent\Desktop\repos\Imagedit"
WshShell.Run """c:\Users\brent\Desktop\repos\Imagedit\scripts\launch-imagedit.bat""", 0, False
