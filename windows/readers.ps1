$ErrorActionPreference = 'Stop'
Add-Type -TypeDefinition @'
using System;
using System.Runtime.InteropServices;
using System.Text;
public static class ReaderEnumeration {
    [DllImport("winscard.dll")] public static extern int SCardEstablishContext(uint scope, IntPtr reserved1, IntPtr reserved2, out IntPtr context);
    [DllImport("winscard.dll", CharSet=CharSet.Unicode)] public static extern int SCardListReadersW(IntPtr context, string groups, char[] readers, ref uint length);
    [DllImport("winscard.dll")] public static extern int SCardReleaseContext(IntPtr context);
    public static string Check() {
        IntPtr context;
        if (SCardEstablishContext(0, IntPtr.Zero, IntPtr.Zero, out context) != 0) return "failure";
        try {
            uint length = 0;
            int result = SCardListReadersW(context, null, null, ref length);
            if (unchecked((uint)result) == 0x8010002E) return "no_reader";
            if (result != 0 || length == 0 || length > 65536) return "failure";
            char[] buffer = new char[length];
            result = SCardListReadersW(context, null, buffer, ref length);
            if (unchecked((uint)result) == 0x8010002E) return "no_reader";
            return result == 0 ? "unsupported" : "failure";
        } finally { SCardReleaseContext(context); }
    }
}
'@
[Console]::Write([ReaderEnumeration]::Check())
