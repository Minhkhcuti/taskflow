package com.taskflow.export;

import org.junit.jupiter.api.Test;
import static org.junit.jupiter.api.Assertions.*;

class ExportFormatsTest {
    @Test void escapesCsvAndBlocksFormulas(){
        assertEquals("\"a,\"\"b\"\"\"",ExportFormats.csvCell("a,\"b\""));
        assertEquals("\"'=2+2\"",ExportFormats.csvCell("=2+2"));
        assertEquals("\"'  @SUM(1)\"",ExportFormats.csvCell("  @SUM(1)"));
        assertEquals("\"'\t=2+2\"",ExportFormats.csvCell("\t=2+2"));
        assertEquals("\"Tài liệu\"",ExportFormats.csvCell("Tài liệu"));
    }
    @Test void workbookCellsAreText(){
        String row=ExportFormats.sheetRow(2,new String[]{"=2+2","<a>&","Tiếng Việt"});
        assertTrue(row.contains("t=\"inlineStr\""));
        assertTrue(row.contains("=2+2"));
        assertTrue(row.contains("&lt;a&gt;&amp;"));
        assertFalse(row.contains("<f>"));
        assertEquals("AA",ExportFormats.column(27));
    }
}
