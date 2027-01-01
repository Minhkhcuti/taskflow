package com.taskflow.export;

import java.io.*;
import java.nio.charset.StandardCharsets;
import java.util.StringJoiner;
import java.util.zip.*;

/** Dependency-free CSV and genuine OOXML workbook writers. All cells are text,
 * so user-entered values cannot become spreadsheet formulas. */
final class ExportFormats {
    private ExportFormats() {}
    static String csvCell(String value) {
        if(value==null)return "\"\"";
        // Spreadsheet formula injection, including leading whitespace/control chars.
        int i=0;
        while(i<value.length() && (Character.isWhitespace(value.charAt(i)) ||
            Character.isISOControl(value.charAt(i)) || Character.isSpaceChar(value.charAt(i)) || value.charAt(i)=='\uFEFF'))i++;
        if((i<value.length() && "=+-@".indexOf(value.charAt(i))>=0) ||
            (!value.isEmpty() && "\t\r\n".indexOf(value.charAt(0))>=0)) value="'"+value;
        return "\""+value.replace("\"","\"\"")+"\"";
    }
    static String csvRow(String[] cells){
        var line=new StringJoiner(",");
        for(String c:cells)line.add(csvCell(c));
        return line+"\r\n";
    }
    static String xml(String value){
        if(value==null)return "";
        var b=new StringBuilder(value.length());
        value.codePoints().forEach(c->{
            if(c=='&')b.append("&amp;");
            else if(c=='<')b.append("&lt;");
            else if(c=='>')b.append("&gt;");
            else if(c==13)b.append("&#13;");
            else if(c==9||c==10||(c>=32&&c<=0xD7FF)||(c>=0xE000&&c<=0xFFFD)||(c>=0x10000&&c<=0x10FFFF))b.appendCodePoint(c);
        });
        return b.toString();
    }
    static String column(int n){
        String s="";
        while(n>0){n--;s=(char)('A'+n%26)+s;n/=26;}
        return s;
    }
    static String sheetRow(int r,String[] cells){
        var b=new StringBuilder("<row r=\""+r+"\">");
        for(int i=0;i<cells.length;i++)b.append("<c r=\"").append(column(i+1)).append(r)
            .append("\" t=\"inlineStr\"").append(r==1?" s=\"1\"":"")
            .append("><is><t xml:space=\"preserve\">").append(xml(cells[i])).append("</t></is></c>");
        return b.append("</row>").toString();
    }
    static void write(OutputStream out,String value)throws IOException {out.write(value.getBytes(StandardCharsets.UTF_8));}
    static void entry(ZipOutputStream zip,String name,String content)throws IOException {
        zip.putNextEntry(new ZipEntry(name));write(zip,content);zip.closeEntry();
    }
    static void workbook(ZipOutputStream zip)throws IOException {
        entry(zip,"[Content_Types].xml","""
            <?xml version="1.0" encoding="UTF-8"?>
            <Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">
            <Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>
            <Default Extension="xml" ContentType="application/xml"/>
            <Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/>
            <Override PartName="/xl/worksheets/sheet1.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>
            <Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/>
            </Types>""");
        entry(zip,"_rels/.rels","""
            <?xml version="1.0" encoding="UTF-8"?>
            <Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
            <Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/>
            </Relationships>""");
        entry(zip,"xl/workbook.xml","""
            <?xml version="1.0" encoding="UTF-8"?>
            <workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">
            <sheets><sheet name="Công việc" sheetId="1" r:id="rId1"/></sheets></workbook>""");
        entry(zip,"xl/_rels/workbook.xml.rels","""
            <?xml version="1.0" encoding="UTF-8"?>
            <Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
            <Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet1.xml"/>
            <Relationship Id="rId2" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/>
            </Relationships>""");
        entry(zip,"xl/styles.xml","""
            <?xml version="1.0" encoding="UTF-8"?>
            <styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">
            <fonts count="2"><font><sz val="11"/><name val="Calibri"/></font><font><b/><color rgb="FFFFFFFF"/><sz val="11"/><name val="Calibri"/></font></fonts>
            <fills count="3"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill><fill><patternFill patternType="solid"><fgColor rgb="FF176E70"/><bgColor indexed="64"/></patternFill></fill></fills>
            <borders count="1"><border><left/><right/><top/><bottom/><diagonal/></border></borders>
            <cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs>
            <cellXfs count="2"><xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/><xf numFmtId="0" fontId="1" fillId="2" borderId="0" xfId="0" applyFont="1" applyFill="1"/></cellXfs>
            <cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles>
            </styleSheet>""");
    }
    static final String SHEET_START="""
        <?xml version="1.0" encoding="UTF-8"?>
        <worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">
        <sheetViews><sheetView workbookViewId="0"><pane ySplit="1" topLeftCell="A2" activePane="bottomLeft" state="frozen"/></sheetView></sheetViews>
        <cols><col min="1" max="1" width="12" customWidth="1"/><col min="2" max="3" width="32" customWidth="1"/><col min="4" max="4" width="56" customWidth="1"/><col min="5" max="14" width="23" customWidth="1"/></cols><sheetData>""";
}
