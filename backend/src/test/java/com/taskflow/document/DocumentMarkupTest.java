package com.taskflow.document;

import com.taskflow.files.OfficeTextPreview;
import org.junit.jupiter.api.Test;
import static org.junit.jupiter.api.Assertions.*;

class DocumentMarkupTest {
    @Test void canonicalizesOnlySafeMarkup(){
        assertEquals("<p style=\"text-align:center;color:#0f766e\"><b>Tiếng Việt</b></p>",
            DocumentMarkup.clean("<p onclick='alert(1)' style='position:fixed;text-align:center;color:#0f766e;background:url(evil)'><b>Tiếng Việt</b></p>"));
        for(String bad:new String[]{"<script>alert(1)</script>","<iframe/>","<img src='bad'/>","<!DOCTYPE x [<!ENTITY e SYSTEM 'file:///etc/passwd'>]><p>&e;</p>","<p>"+"x".repeat(262144)+"</p>"})
            assertThrows(IllegalArgumentException.class,()->DocumentMarkup.clean(bad));
    }
    @Test void acceptsOnlyKnownTypography(){
        String safe="<p style=\"font-family:times new roman;font-size:14pt;background-color:#fff2a8;line-height:1.5\">Tiếng Việt</p>";
        assertEquals(safe,DocumentMarkup.clean(safe));
        assertEquals("<p>Text</p>",DocumentMarkup.clean("<p style=\"font-family:url(evil);line-height:900;background-color:url(evil)\">Text</p>"));
    }
    @Test void generatesReadableWordDocumentWithUnicode(){
        String content="<h1 style=\"text-align:center\">Báo cáo</h1><p><strong>Việt Nam</strong></p><table><tbody><tr><td>Thế Tú</td><td>2027</td></tr></tbody></table>";
        byte[] doc=DocumentWord.write(content);
        String preview=OfficeTextPreview.docx(doc);
        assertTrue(preview.contains("Báo cáo"));
        assertTrue(preview.contains("Việt Nam"));
        assertTrue(preview.contains("Thế Tú"));
        assertThrows(IllegalArgumentException.class,()->OfficeTextPreview.docx(new byte[]{1,2,3}));
    }
}
