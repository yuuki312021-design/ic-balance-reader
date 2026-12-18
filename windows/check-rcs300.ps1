$ErrorActionPreference = 'Stop'
try {
    $matches = @(Get-PnpDevice -PresentOnly -ErrorAction Stop | Where-Object { $_.InstanceId -match '^USB\\VID_054C&PID_0DC[89]([&\\]|$)' })
    if ($matches.Count -eq 0) { [Console]::Write('not_detected'); exit }
    Add-Type -TypeDefinition @'
using System;
using System.Runtime.InteropServices;
public static class RcS300Probe {
    [DllImport("winscard.dll")] static extern int SCardEstablishContext(uint scope, IntPtr reserved1, IntPtr reserved2, out IntPtr context);
    [DllImport("winscard.dll", CharSet=CharSet.Unicode)] static extern int SCardListReadersW(IntPtr context, string groups, char[] readers, ref uint length);
    [DllImport("winscard.dll", CharSet=CharSet.Unicode)] static extern int SCardConnectW(IntPtr context, string reader, uint share, uint preferred, out IntPtr card, out uint protocol);
    [DllImport("winscard.dll")] static extern int SCardDisconnect(IntPtr card, uint disposition);
    [DllImport("winscard.dll")] static extern int SCardReleaseContext(IntPtr context);
    public static string Check() {
        IntPtr context;
        if (SCardEstablishContext(0, IntPtr.Zero, IntPtr.Zero, out context) != 0) return "usb_detected_pcsc_unavailable";
        try {
            uint length = 0;
            if (SCardListReadersW(context, null, null, ref length) != 0 || length == 0 || length > 65536) return "usb_detected_pcsc_not_detected";
            char[] names = new char[length];
            if (SCardListReadersW(context, null, names, ref length) != 0) return "usb_detected_pcsc_unavailable";
            string selected = null;
            foreach (string name in new string(names).Split('\0')) {
                if (name.IndexOf("FeliCa Port/PaSoRi 4.0", StringComparison.OrdinalIgnoreCase) >= 0 || name.IndexOf("RC-S300", StringComparison.OrdinalIgnoreCase) >= 0) {
                    if (selected != null) return "usb_detected_multiple_pcsc_readers";
                    selected = name;
                }
            }
            if (selected == null) return "usb_detected_pcsc_not_detected";
            IntPtr card;
            uint protocol;
            int result = SCardConnectW(context, selected, 2, 3, out card, out protocol);
            if (result == 0) { SCardDisconnect(card, 0); return "usb_detected_pcsc_card_present"; }
            if (unchecked((uint)result) == 0x8010000C) return "usb_detected_pcsc_no_card";
            return "usb_detected_pcsc_error_" + unchecked((uint)result).ToString("X8");
        } finally { SCardReleaseContext(context); }
    }
}
'@
    [Console]::Write([RcS300Probe]::Check())
} catch {
    [Console]::Write('enumeration_failed')
    exit 1
}
