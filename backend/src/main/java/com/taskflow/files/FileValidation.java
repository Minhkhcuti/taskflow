package com.taskflow.files;

import org.springframework.http.HttpStatus;
import org.springframework.web.multipart.MultipartFile;
import org.springframework.web.server.ResponseStatusException;

import javax.imageio.ImageIO;
import javax.imageio.ImageReader;
import javax.imageio.stream.MemoryCacheImageInputStream;
import java.awt.*;
import java.awt.image.BufferedImage;
import java.io.*;
import java.nio.ByteBuffer;
import java.nio.charset.*;
import java.text.Normalizer;
import java.util.*;
import java.util.zip.ZipInputStream;

final class FileValidation {
    static final int MIB = 1024 * 1024;
    record Accepted(String name, String type, byte[] bytes) {}

    static Accepted attachment(MultipartFile part) {
        String name = safeName(part.getOriginalFilename());
        byte[] bytes = read(part, 10 * MIB);
        String ext = name.substring(name.lastIndexOf('.') + 1).toLowerCase(Locale.ROOT);
        String type = switch (ext) {
            case "png", "jpg", "jpeg" -> {
                image(bytes, ext, true).flush();
                yield ext.equals("png") ? "image/png" : "image/jpeg";
            }
            case "pdf" -> {
                if (!starts(bytes, "%PDF-")) throw invalid();
                yield "application/pdf";
            }
            case "txt", "csv" -> {
                try {
                    String decoded = StandardCharsets.UTF_8.newDecoder().decode(ByteBuffer.wrap(bytes)).toString();
                    if (decoded.chars().anyMatch(c -> c < 32 && c != 9 && c != 10 && c != 13)) throw invalid();
                } catch (CharacterCodingException e) { throw invalid(); }
                yield ext.equals("csv") ? "text/csv" : "text/plain";
            }
            case "docx", "xlsx", "pptx" -> {
                verifyOffice(bytes, ext);
                yield switch (ext) {
                    case "docx" -> "application/vnd.openxmlformats-officedocument.wordprocessingml.document";
                    case "xlsx" -> "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet";
                    default -> "application/vnd.openxmlformats-officedocument.presentationml.presentation";
                };
            }
            default -> throw invalid();
        };
        return new Accepted(name, type, bytes);
    }

    // Decode/re-encode avatars; never store SVG, EXIF, scripts or the original file.
    static byte[] avatar(MultipartFile part) {
        byte[] bytes = read(part, 2 * MIB);
        BufferedImage source = image(bytes, null, true);
        int dim = Math.min(source.getWidth(), source.getHeight());
        BufferedImage result = new BufferedImage(256, 256, BufferedImage.TYPE_INT_RGB);
        Graphics2D g = result.createGraphics();
        try {
            g.setColor(Color.WHITE);
            g.fillRect(0, 0, 256, 256);
            g.setRenderingHint(RenderingHints.KEY_INTERPOLATION, RenderingHints.VALUE_INTERPOLATION_BICUBIC);
            int x = (source.getWidth()-dim)/2, y = (source.getHeight()-dim)/2;
            g.drawImage(source, 0, 0, 256, 256, x, y, x+dim, y+dim, null);
        } finally { g.dispose(); source.flush(); }
        try (var out = new ByteArrayOutputStream()) {
            if (!ImageIO.write(result, "jpeg", out)) throw invalid();
            return out.toByteArray();
        } catch (IOException e) { throw invalid(); }
        finally { result.flush(); }
    }

    private static BufferedImage image(byte[] bytes, String extension, boolean decode) {
        try (var input = new MemoryCacheImageInputStream(new ByteArrayInputStream(bytes))) {
            Iterator<ImageReader> readers = ImageIO.getImageReaders(input);
            if (!readers.hasNext()) throw invalid();
            ImageReader reader = readers.next();
            try {
                String format = reader.getFormatName().toLowerCase(Locale.ROOT);
                if (!format.equals("png") && !format.equals("jpeg") && !format.equals("jpg")) throw invalid();
                if (extension != null && extension.equals("png") != format.equals("png")) throw invalid();
                reader.setInput(input, true, true);
                int w = reader.getWidth(0), h = reader.getHeight(0);
                // Bound decompression and memory, even when compressed file is tiny.
                if (w < 1 || h < 1 || w > 4096 || h > 4096 || (long)w*h > 12_000_000) throw invalid();
                return decode ? reader.read(0) : null;
            } finally { reader.dispose(); }
        } catch (IOException | IllegalArgumentException e) { throw invalid(); }
    }

    private static void verifyOffice(byte[] bytes, String ext) {
        if (bytes.length < 4 || bytes[0] != 'P' || bytes[1] != 'K' || bytes[2] != 3 || bytes[3] != 4) throw invalid();
        String main = switch(ext) { case "docx" -> "word/document.xml"; case "xlsx" -> "xl/workbook.xml"; default -> "ppt/presentation.xml"; };
        boolean types=false, document=false;
        long expanded=0; int count=0;
        byte[] buffer=new byte[8192];
        try (var zip=new ZipInputStream(new ByteArrayInputStream(bytes))) {
            for (var entry=zip.getNextEntry();entry!=null;entry=zip.getNextEntry()) {
                String name=entry.getName().toLowerCase(Locale.ROOT);
                if (++count>1000 || name.contains("vbaproject") || name.startsWith("/") || name.contains("..") || name.contains("\\")) throw invalid();
                types |= entry.getName().equals("[Content_Types].xml");
                document |= entry.getName().equals(main);
                for(int n;(n=zip.read(buffer))!=-1;) {
                    expanded+=n;
                    if(expanded>60L*MIB) throw invalid();
                }
            }
        } catch (IOException e) { throw invalid(); }
        if(!types || !document) throw invalid();
    }
    private static boolean starts(byte[] b, String magic) {
        byte[] m=magic.getBytes(StandardCharsets.US_ASCII);
        return b.length>=m.length && Arrays.equals(b,0,m.length,m,0,m.length);
    }
    private static byte[] read(MultipartFile file, int max) {
        if(file.isEmpty()) throw invalid();
        if(file.getSize()>max) throw new ResponseStatusException(HttpStatus.CONTENT_TOO_LARGE,"File exceeds size limit");
        try (var in=file.getInputStream()) {
            byte[] bytes=in.readNBytes(max+1);
            if(bytes.length>max) throw new ResponseStatusException(HttpStatus.CONTENT_TOO_LARGE,"File exceeds size limit");
            return bytes;
        } catch(IOException e) { throw invalid(); }
    }
    private static String safeName(String value) {
        if(value==null) throw invalid();
        String name=Normalizer.normalize(value,Normalizer.Form.NFC).replace('\\','/');
        name=name.substring(name.lastIndexOf('/')+1).strip();
        if(name.isBlank() || name.length()>180 || name.lastIndexOf('.')<1 ||
                name.codePoints().anyMatch(c -> Character.isISOControl(c) || Character.getType(c)==Character.FORMAT || c=='"' || c==':')) throw invalid();
        return name;
    }
    private static ResponseStatusException invalid() {
        return new ResponseStatusException(HttpStatus.BAD_REQUEST,"Unsupported or invalid file");
    }
}
