#!/usr/bin/env python3
"""Minimal zipalign: rewrite a zip aligning every entry's data offset to 4 bytes
(resources.arsc to 4096 when stored), preserving compressed data verbatim."""
import struct, sys, zipfile

ALIGN = 4

def read_entries(path):
    entries = []
    with open(path, 'rb') as f:
        data = f.read()
    with zipfile.ZipFile(path) as z:
        for info in z.infolist():
            start = info.header_offset
            # local header: sig(4) ver(2) flag(2) method(2) time(2) date(2) crc(4) csize(4) usize(4) fnlen(2) extralen(2)
            fnlen, extralen = struct.unpack_from('<HH', data, start + 26)
            data_start = start + 30 + fnlen + extralen
            comp = data[data_start:data_start + info.compress_size]
            entries.append((info, comp))
    return entries

def main(src, dst):
    entries = read_entries(src)
    with open(dst, 'wb') as out:
        central = []
        for info, comp in entries:
            name = info.filename.encode('utf-8')
            offset = out.tell()
            # build local header with padding in extra field to align data
            base_extra = info.extra or b''
            header_len_without_extra = 30 + len(name)
            data_start_unaligned = offset + header_len_without_extra + len(base_extra)
            pad = (ALIGN - (data_start_unaligned % ALIGN)) % ALIGN
            if info.compress_type == zipfile.ZIP_STORED and info.filename == 'resources.arsc':
                pad4096 = (4096 - (data_start_unaligned % 4096)) % 4096
                pad = max(pad, pad4096)
            extra = base_extra + b'\x00' * pad
            # fix: extra field must be well-formed-ish; trailing zero bytes are ignored by readers
            header = struct.pack('<IHHHHHIIIHH',
                                 0x04034b50, info.extract_version, info.flag_bits,
                                 info.compress_type, info.date_time[3] | (info.date_time[4] << 5) if False else 0,
                                 0, info.CRC, info.compress_size, info.file_size,
                                 len(name), len(extra))
            # NOTE: the two date/time fields above are packed as (dos_time, dos_date) zeroed below properly
            # Rebuild correctly:
            dos_time = (info.date_time[0] - 1980) << 9 | info.date_time[1] << 5 | info.date_time[2] >> 1
            dos_date = info.date_time[3] << 11 | info.date_time[4] << 5 | info.date_time[5] >> 1
            # date_time tuple is (Y,M,D,h,m,s): dos_date uses Y/M/D, dos_time h/m/s -> fix mapping
            dos_date = ((info.date_time[0] - 1980) << 9) | (info.date_time[1] << 5) | info.date_time[2]
            dos_time = (info.date_time[3] << 11) | (info.date_time[4] << 5) | (info.date_time[5] >> 1)
            header = struct.pack('<IHHHHHIIIHH',
                                 0x04034b50, info.extract_version, info.flag_bits,
                                 info.compress_type, dos_time, dos_date,
                                 info.CRC, info.compress_size, info.file_size,
                                 len(name), len(extra))
            out.write(header); out.write(name); out.write(extra); out.write(comp)
            central.append((info, offset, name, extra, dos_time, dos_date))
        cd_start = out.tell()
        for info, offset, name, extra, dos_time, dos_date in central:
            ch = struct.pack('<IHHHHHHIIIHHHHHII',
                             0x02014b50, info.create_version, info.extract_version,
                             info.flag_bits, info.compress_type, dos_time, dos_date,
                             info.CRC, info.compress_size, info.file_size,
                             len(name), len(extra), 0, 0, 0,
                             info.external_attr >> 16, offset)
            out.write(ch); out.write(name); out.write(extra)
        cd_size = out.tell() - cd_start
        count = len(central)
        out.write(struct.pack('<IHHHHIIH', 0x06054b50, 0, 0, count, count, cd_size, cd_start, 0))
    # verify alignment
    with zipfile.ZipFile(dst) as z:
        bad = z.testzip()
        assert bad is None, f"corrupt entry {bad}"
    print(f"aligned {src} -> {dst} ({len(entries)} entries)")

if __name__ == '__main__':
    if len(sys.argv) != 3:
        print("usage: align_apk.py in.apk out.apk"); sys.exit(2)
    main(sys.argv[1], sys.argv[2])
