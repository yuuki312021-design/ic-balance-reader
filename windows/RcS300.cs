// Transparent-session approach for the Sony RC-S300 is based on nfctap-pcsc
// (https://github.com/yufunagi/nfctap), MIT License.
// See LICENSE-nfctap-MIT.txt in this directory.
using System;
using System.Collections.Generic;
using System.Runtime.InteropServices;

public static class RcS300 {
    [DllImport("winscard.dll")] static extern int SCardEstablishContext(uint scope, IntPtr reserved1, IntPtr reserved2, out IntPtr context);
    [DllImport("winscard.dll", CharSet=CharSet.Unicode)] static extern int SCardListReadersW(IntPtr context, string groups, char[] readers, ref uint length);
    [DllImport("winscard.dll", CharSet=CharSet.Unicode)] static extern int SCardConnectW(IntPtr context, string reader, uint share, uint preferred, out IntPtr card, out uint protocol);
    [DllImport("winscard.dll")] static extern int SCardControl(IntPtr card, uint code, byte[] input, uint inputLength, byte[] output, uint outputLength, out uint returned);
    [DllImport("winscard.dll")] static extern int SCardDisconnect(IntPtr card, uint disposition);
    [DllImport("winscard.dll")] static extern int SCardReleaseContext(IntPtr context);
    public static string Stage = "init";
    static readonly byte[] Start = { 0xFF, 0xC2, 0x00, 0x00, 0x02, 0x81, 0x00 };
    static readonly byte[] End = { 0xFF, 0xC2, 0x00, 0x00, 0x02, 0x82, 0x00 };
    static readonly byte[] SwitchFelica = { 0xFF, 0xC2, 0x00, 0x02, 0x04, 0x8F, 0x02, 0x03, 0x00 };
    static readonly byte[] Poll = { 0x06, 0x00, 0x00, 0x03, 0x01, 0x00 };

    public static byte[] ExchangeCommand(byte[] frame, uint timeout) {
        if (frame == null || frame.Length == 0 || frame.Length > 200 || frame[0] != frame.Length) throw new ArgumentException();
        byte[] timer = BitConverter.GetBytes(timeout);
        List<byte> result = new List<byte>(new byte[] { 0xFF, 0xC2, 0x00, 0x01, (byte)(9 + frame.Length), 0x5F, 0x46, 0x04, timer[0], timer[1], timer[2], timer[3], 0x95, (byte)frame.Length });
        result.AddRange(frame);
        result.Add(0x00);
        return result.ToArray();
    }
    public static byte[] ParseExchange(byte[] response) {
        if (response == null || response.Length < 2) { Stage = "shortapdu"; throw new FormatException(); }
        if (response[response.Length-2] != 0x90 || response[response.Length-1] != 0x00) { Stage = "apdustatus" + response[response.Length-2].ToString("x2") + response[response.Length-1].ToString("x2"); throw new FormatException(); }
        int end = response.Length - 2;
        byte[] payload = null;
        bool statusSeen = false;
        int position = 0;
        while (position < end) {
            int tag = response[position++];
            if ((tag & 0x1F) == 0x1F) {
                int count = 0;
                byte next;
                do { if (position >= end || ++count > 3) throw new FormatException(); next = response[position++]; tag = (tag << 8) | next; } while ((next & 0x80) != 0);
            }
            if (position >= end) throw new FormatException();
            int length = response[position++];
            if (length >= 0x80) {
                int count = length & 0x7F;
                if (count < 1 || count > 2 || position + count > end) throw new FormatException();
                length = 0;
                while (count-- > 0) length = (length << 8) | response[position++];
            }
            if (length > end - position) throw new FormatException();
            if (tag == 0xC0) {
                if (statusSeen || length != 3 || response[position] != 0 || response[position+1] != 0x90 || response[position+2] != 0x00) { Stage = "tlvstatus" + (length == 3 ? response[position].ToString("x2") + response[position+1].ToString("x2") + response[position+2].ToString("x2") : "length"); throw new FormatException(); }
                statusSeen = true;
            }
            if (tag == 0x96 && (length != 2 || response[position] != 0 || response[position+1] != 0)) throw new FormatException();
            if (tag == 0x97) {
                if (payload != null) throw new FormatException();
                payload = new byte[length];
                Array.Copy(response, position, payload, 0, length);
            }
            position += length;
        }
        if (payload == null || !statusSeen) { Stage = "missingpayload"; throw new FormatException(); }
        return payload;
    }
    public static byte[] PollIdentity(byte[] frame) {
        if (frame == null || frame.Length != 20 || frame[0] != 20 || frame[1] != 0x01 || frame[18] != 0 || frame[19] != 3) throw new FormatException();
        byte[] id = new byte[8];
        Array.Copy(frame, 2, id, 0, 8);
        return id;
    }
    public static byte[] ReadCommand(byte[] id) {
        if (id == null || id.Length != 8) throw new ArgumentException();
        byte[] command = { 0x10, 0x06, 0,0,0,0,0,0,0,0, 0x01, 0x8B, 0x00, 0x01, 0x80, 0x00 };
        Array.Copy(id, 0, command, 2, 8);
        return command;
    }
    public static int DecodeBalance(byte[] frame, byte[] id) {
        if (id == null || id.Length != 8 || frame == null || frame.Length != 29 || frame[0] != 29 || frame[1] != 0x07) throw new FormatException();
        for (int index = 0; index < 8; index++) if (frame[index+2] != id[index]) throw new FormatException();
        if (frame[10] != 0 || frame[11] != 0 || frame[12] != 1) throw new FormatException();
        return frame[24] | (frame[25] << 8);
    }
    public const int HistoryBlocks = 20;
    const int HistoryChunk = 4;
    public static byte[] ReadHistoryCommand(byte[] id, int start, int count) {
        if (id == null || id.Length != 8 || start < 0 || count < 1 || count > HistoryChunk || start + count > HistoryBlocks) throw new ArgumentException();
        byte[] command = new byte[14 + 2 * count];
        command[0] = (byte)command.Length;
        command[1] = 0x06;
        Array.Copy(id, 0, command, 2, 8);
        command[10] = 0x01;
        command[11] = 0x0F;
        command[12] = 0x09;
        command[13] = (byte)count;
        for (int index = 0; index < count; index++) { command[14 + 2 * index] = 0x80; command[15 + 2 * index] = (byte)(start + index); }
        return command;
    }
    public static byte[] DecodeBlocks(byte[] frame, byte[] id, int count) {
        if (id == null || id.Length != 8 || count < 1 || count > HistoryChunk || frame == null || frame.Length != 13 + 16 * count || frame[0] != frame.Length || frame[1] != 0x07) throw new FormatException();
        for (int index = 0; index < 8; index++) if (frame[index+2] != id[index]) throw new FormatException();
        if (frame[10] != 0 || frame[11] != 0 || frame[12] != count) throw new FormatException();
        byte[] blocks = new byte[16 * count];
        Array.Copy(frame, 13, blocks, 0, blocks.Length);
        return blocks;
    }
    static bool ValidDate(int year, int month, int day) {
        if (month < 1 || month > 12 || day < 1) return false;
        return day <= DateTime.DaysInMonth(year, month);
    }
    static string HistoryKind(int device, int process) {
        if (device == 0xC7 || device == 0xC8 || process == 0x46 || process == 0x4A || process == 0x4B || process == 0xC6 || process == 0xC7) return "purchase";
        if (process == 0x02 || process == 0x14 || process == 0x15 || process == 0x1F) return "charge";
        if (process == 0x01 || process == 0x04 || process == 0x05 || process == 0x06 || process == 0x0D || process == 0x0F) return "fare";
        return "other";
    }
    // blocks: 16 bytes each, newest first. Returns 'YYYYMMDD,kind,balance,delta' entries (delta 'x' when unknown). Empty or invalid blocks are dropped.
    public static string[] DecodeHistory(byte[] blocks) {
        if (blocks == null || blocks.Length % 16 != 0) throw new FormatException();
        int total = blocks.Length / 16;
        int[] dates = new int[total];
        int[] balances = new int[total];
        string[] kinds = new string[total];
        for (int index = 0; index < total; index++) {
            int o = index * 16;
            bool empty = true;
            for (int k = 0; k < 16; k++) if (blocks[o + k] != 0) { empty = false; break; }
            if (empty) continue;
            int packed = (blocks[o + 4] << 8) | blocks[o + 5];
            int year = 2000 + (packed >> 9), month = (packed >> 5) & 15, day = packed & 31;
            if (!ValidDate(year, month, day)) continue;
            dates[index] = year * 10000 + month * 100 + day;
            balances[index] = blocks[o + 10] | (blocks[o + 11] << 8);
            kinds[index] = HistoryKind(blocks[o], blocks[o + 1]);
        }
        List<string> entries = new List<string>();
        for (int index = 0; index < total; index++) {
            if (kinds[index] == null) continue;
            string delta = index + 1 < total && kinds[index + 1] != null ? (balances[index] - balances[index + 1]).ToString(System.Globalization.CultureInfo.InvariantCulture) : "x";
            entries.Add(dates[index].ToString("D8", System.Globalization.CultureInfo.InvariantCulture) + "," + kinds[index] + "," + balances[index].ToString(System.Globalization.CultureInfo.InvariantCulture) + "," + delta);
        }
        return entries.ToArray();
    }
    static byte[] Control(IntPtr card, byte[] command) {
        byte[] buffer = new byte[512];
        uint length;
        int result = SCardControl(card, 0x003136B0, command, (uint)command.Length, buffer, (uint)buffer.Length, out length);
        if (result != 0 || length > buffer.Length) throw new InvalidOperationException();
        byte[] output = new byte[length];
        Array.Copy(buffer, output, length);
        return output;
    }
    static void CheckStatus(byte[] response) {
        if (response.Length < 7 || response[response.Length-2] != 0x90 || response[response.Length-1] != 0 || response[0] != 0xC0 || response[1] != 3 || response[2] != 0 || response[3] != 0x90 || response[4] != 0) throw new InvalidOperationException();
    }
    public static string ConnectionFailure(uint error) {
        return error == 0x8010000C || error == 0x80100069 ? "no_card" : "failure";
    }
    public static string Read() {
        IntPtr context;
        if (SCardEstablishContext(0, IntPtr.Zero, IntPtr.Zero, out context) != 0) return "failure";
        try {
            uint length = 0;
            if (SCardListReadersW(context, null, null, ref length) != 0 || length == 0 || length > 65536) return "no_reader";
            char[] names = new char[length];
            if (SCardListReadersW(context, null, names, ref length) != 0) return "failure";
            string reader = null;
            foreach (string name in new string(names).Split('\0')) {
                if (name.IndexOf("FeliCa Port/PaSoRi 4.0", StringComparison.OrdinalIgnoreCase) >= 0 || name.IndexOf("RC-S300", StringComparison.OrdinalIgnoreCase) >= 0) {
                    if (reader != null) return "unsupported";
                    reader = name;
                }
            }
            if (reader == null) return "no_reader";
            IntPtr card;
            uint protocol;
            int connected = SCardConnectW(context, reader, 2, 3, out card, out protocol);
            if (connected != 0) return ConnectionFailure(unchecked((uint)connected));
            SCardDisconnect(card, 0);
            if (SCardConnectW(context, reader, 3, 0, out card, out protocol) != 0) return "failure";
            bool started = false;
            try {
                Stage = "start";
                CheckStatus(Control(card, Start));
                started = true;
                Stage = "switch";
                CheckStatus(Control(card, SwitchFelica));
                Stage = "poll";
                byte[] pollResponse = Control(card, ExchangeCommand(Poll, 3625));
                Stage = "pollparse";
                byte[] pollFrame = ParseExchange(pollResponse);
                Stage = "pollidentity";
                byte[] id = PollIdentity(pollFrame);
                Stage = "read";
                byte parameter = pollFrame[15];
                uint units = (uint)(((parameter >> 3) & 7) + 1 + (parameter & 7) + 1) * (uint)(1 << (2 * (parameter >> 6)));
                uint readTimeout = (units * 102400 + 338) / 339;
                int balance = DecodeBalance(ParseExchange(Control(card, ExchangeCommand(ReadCommand(id), readTimeout))), id);
                string output = "success:" + balance.ToString(System.Globalization.CultureInfo.InvariantCulture);
                try {
                    Stage = "history";
                    uint perBlock = (uint)(((parameter >> 3) & 7) + 1 + (parameter & 7) + 1) * (uint)(1 << (2 * (parameter >> 6)));
                    uint historyTimeout = (perBlock * (uint)HistoryChunk * 102400 + 338) / 339;
                    byte[] all = new byte[16 * HistoryBlocks];
                    for (int start = 0; start < HistoryBlocks; start += HistoryChunk) {
                        byte[] part = DecodeBlocks(ParseExchange(Control(card, ExchangeCommand(ReadHistoryCommand(id, start, HistoryChunk), historyTimeout))), id, HistoryChunk);
                        Array.Copy(part, 0, all, start * 16, part.Length);
                    }
                    output += "|" + string.Join(";", DecodeHistory(all));
                } catch { }
                return output;
            } catch { return "failure"; }
            finally {
                if (started) { try { CheckStatus(Control(card, End)); } catch {} }
                SCardDisconnect(card, 0);
            }
        } finally { SCardReleaseContext(context); }
    }
}
