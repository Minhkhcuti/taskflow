package com.taskflow.document;

import org.w3c.dom.*;
import javax.xml.parsers.DocumentBuilderFactory;
import java.io.*;
import java.nio.charset.StandardCharsets;
import java.util.*;
import java.util.zip.*;

/** Small standards-based DOCX writer for the same limited document model as the editor. */
public final class DocumentWord {
    private DocumentWord(){}
    private static final Set<String> BLOCK=Set.of("p","div","h1","h2","h3","blockquote","pre","ul","ol","li","table");
    private static final String NS="http://schemas.openxmlformats.org/wordprocessingml/2006/main";
    private record Format(boolean bold,boolean italic,boolean underline,boolean strike,String color,int size,String align,String family,String highlight,int line,String script){
        Format element(Element e){
            String t=e.getTagName();boolean b=bold||Set.of("b","strong","h1","h2","h3","th").contains(t),i=italic||Set.of("i","em","blockquote").contains(t),u=underline||t.equals("u"),s=strike||Set.of("s","strike").contains(t);
            String c=color,a=align,ff=family,bg=highlight;int ln=line;int z=switch(t){case "h1"->44;case "h2"->36;case "h3"->30;default->size;};
            for(String item:e.getAttribute("style").split(";")){
                String[] x=item.split(":",2);if(x.length!=2)continue;
                switch(x[0]){
                    case "font-weight" -> b=Set.of("bold","700").contains(x[1]);
                    case "font-style" -> i=x[1].equals("italic");
                    case "text-decoration","text-decoration-line" -> {u=x[1].contains("underline");s=x[1].contains("line-through");}
                    case "color" -> c=x[1].substring(1);
                    case "font-size" -> z=x[1].endsWith("pt")?Integer.parseInt(x[1].replace("pt",""))*2:(int)Math.round(Integer.parseInt(x[1].replace("px",""))*1.5);
                    case "font-family" -> ff=x[1];
                    case "background-color" -> bg=x[1].substring(1);
                    case "line-height" -> ln=(int)Math.round(Double.parseDouble(x[1])*240);
                    case "text-align" -> a=x[1].equals("justify")?"both":x[1];
                }
            }
            return new Format(b,i,u,s,c,z,a,ff,bg,ln,t.equals("sup")?"superscript":t.equals("sub")?"subscript":script);
        }
    }
    private static final Format DEFAULT=new Format(false,false,false,false,"172536",24,"left","arial","",360,"");
    public static byte[] write(String content){
        try{
            String clean=DocumentMarkup.clean(content);
            var f=DocumentBuilderFactory.newInstance();f.setFeature("http://apache.org/xml/features/disallow-doctype-decl",true);
            var root=f.newDocumentBuilder().parse(new ByteArrayInputStream(("<root>"+clean+"</root>").getBytes(StandardCharsets.UTF_8))).getDocumentElement();
            StringBuilder body=new StringBuilder();
            blocks(root,DEFAULT,body);
            if(body.isEmpty())body.append("<w:p/>");
            String document="<?xml version=\"1.0\" encoding=\"UTF-8\" standalone=\"yes\"?><w:document xmlns:w=\""+NS+"\"><w:body>"+body+"<w:sectPr><w:pgSz w:w=\"11906\" w:h=\"16838\"/><w:pgMar w:top=\"1134\" w:right=\"1134\" w:bottom=\"1134\" w:left=\"1134\"/></w:sectPr></w:body></w:document>";
            ByteArrayOutputStream result=new ByteArrayOutputStream();
            try(ZipOutputStream zip=new ZipOutputStream(result)){
                entry(zip,"[Content_Types].xml","<?xml version=\"1.0\" encoding=\"UTF-8\"?><Types xmlns=\"http://schemas.openxmlformats.org/package/2006/content-types\"><Default Extension=\"rels\" ContentType=\"application/vnd.openxmlformats-package.relationships+xml\"/><Default Extension=\"xml\" ContentType=\"application/xml\"/><Override PartName=\"/word/document.xml\" ContentType=\"application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml\"/></Types>");
                entry(zip,"_rels/.rels","<?xml version=\"1.0\" encoding=\"UTF-8\"?><Relationships xmlns=\"http://schemas.openxmlformats.org/package/2006/relationships\"><Relationship Id=\"rId1\" Type=\"http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument\" Target=\"word/document.xml\"/></Relationships>");
                entry(zip,"word/document.xml",document);
            }
            return result.toByteArray();
        }catch(Exception e){throw new IllegalArgumentException("Invalid document content");}
    }
    private static void entry(ZipOutputStream zip,String name,String content)throws IOException{zip.putNextEntry(new ZipEntry(name));zip.write(content.getBytes(StandardCharsets.UTF_8));zip.closeEntry();}
    private static String escape(String text){return text.replace("&","&amp;").replace("<","&lt;").replace(">","&gt;");}
    private static void run(String text,Format f,StringBuilder out){
        if(text.isEmpty())return;
        out.append("<w:r><w:rPr><w:rFonts w:ascii=\"").append(f.family).append("\" w:hAnsi=\"").append(f.family).append("\" w:cs=\"").append(f.family).append("\"/>");
        if(f.bold)out.append("<w:b/>");if(f.italic)out.append("<w:i/>");if(f.strike)out.append("<w:strike/>");
        out.append("<w:color w:val=\"").append(f.color).append("\"/><w:sz w:val=\"").append(f.size).append("\"/>");if(f.underline)out.append("<w:u w:val=\"single\"/>");if(!f.highlight.isEmpty())out.append("<w:shd w:val=\"clear\" w:color=\"auto\" w:fill=\"").append(f.highlight).append("\"/>");if(!f.script.isEmpty())out.append("<w:vertAlign w:val=\"").append(f.script).append("\"/>");out.append("</w:rPr>");
        String[] lines=text.split("\\R",-1);
        for(int n=0;n<lines.length;n++){if(n>0)out.append("<w:br/>");out.append("<w:t xml:space=\"preserve\">").append(escape(lines[n])).append("</w:t>");}
        out.append("</w:r>");
    }
    private static void inline(Node node,Format f,StringBuilder out){
        if(node.getNodeType()==Node.TEXT_NODE){run(node.getNodeValue(),f,out);return;}
        if(!(node instanceof Element e))return;
        if(e.getTagName().equals("br")){out.append("<w:r><w:br/></w:r>");return;}
        Format next=f.element(e);
        for(Node c=e.getFirstChild();c!=null;c=c.getNextSibling())inline(c,next,out);
    }
    private static void paragraph(StringBuilder runs,Format f,StringBuilder out){
        out.append("<w:p><w:pPr><w:spacing w:after=\"120\" w:line=\"").append(f.line).append("\" w:lineRule=\"auto\"/><w:jc w:val=\"").append(f.align).append("\"/></w:pPr>").append(runs).append("</w:p>");
        runs.setLength(0);
    }
    private static void blocks(Element parent,Format f,StringBuilder out){
        StringBuilder runs=new StringBuilder();
        for(Node c=parent.getFirstChild();c!=null;c=c.getNextSibling()){
            if(c instanceof Element e&&BLOCK.contains(e.getTagName())){
                if(!runs.isEmpty())paragraph(runs,f,out);
                block(e,f,out);
            }else inline(c,f,runs);
        }
        if(!runs.isEmpty())paragraph(runs,f,out);
    }
    private static void block(Element e,Format inherited,StringBuilder out){
        Format f=inherited.element(e);String t=e.getTagName();
        if(t.equals("table")){table(e,f,out);return;}
        if(t.equals("ul")||t.equals("ol")){
            int i=0;
            for(Node n=e.getFirstChild();n!=null;n=n.getNextSibling())if(n instanceof Element item&&item.getTagName().equals("li")){
                StringBuilder runs=new StringBuilder();run(t.equals("ul")?"• ":++i+". ",f,runs);
                for(Node c=item.getFirstChild();c!=null;c=c.getNextSibling()){
                    if(c instanceof Element child&&BLOCK.contains(child.getTagName())){if(!runs.isEmpty())paragraph(runs,f,out);block(child,f,out);}
                    else inline(c,f.element(item),runs);
                }
                if(!runs.isEmpty())paragraph(runs,f,out);
            }
            return;
        }
        int start=out.length();blocks(e,f,out);if(out.length()==start)paragraph(new StringBuilder(),f,out);
    }
    private static void table(Element e,Format f,StringBuilder out){
        out.append("<w:tbl><w:tblPr><w:tblW w:w=\"0\" w:type=\"auto\"/><w:tblBorders><w:top w:val=\"single\" w:sz=\"4\"/><w:left w:val=\"single\" w:sz=\"4\"/><w:bottom w:val=\"single\" w:sz=\"4\"/><w:right w:val=\"single\" w:sz=\"4\"/><w:insideH w:val=\"single\" w:sz=\"4\"/><w:insideV w:val=\"single\" w:sz=\"4\"/></w:tblBorders></w:tblPr>");
        List<Element> rows=new ArrayList<>();
        for(Node n=e.getFirstChild();n!=null;n=n.getNextSibling())if(n instanceof Element r){
            if(r.getTagName().equals("tr"))rows.add(r);
            else if(Set.of("thead","tbody","tfoot").contains(r.getTagName()))
                for(Node child=r.getFirstChild();child!=null;child=child.getNextSibling())if(child instanceof Element row&&row.getTagName().equals("tr"))rows.add(row);
        }
        if(rows.isEmpty()) {out.append("<w:tblGrid><w:gridCol w:w=\"9000\"/></w:tblGrid><w:tr><w:tc><w:p/></w:tc></w:tr></w:tbl>");return;}
        int cols=1;
        for(int i=0;i<rows.size();i++){int n=0;for(Node c=rows.get(i).getFirstChild();c!=null;c=c.getNextSibling())if(c instanceof Element cell&&Set.of("td","th").contains(cell.getTagName()))n++;cols=Math.max(cols,n);}
        out.append("<w:tblGrid>");for(int i=0;i<cols;i++)out.append("<w:gridCol w:w=\"").append(9000/cols).append("\"/>");out.append("</w:tblGrid>");
        for(int i=0;i<rows.size();i++){
            out.append("<w:tr>");
            int count=0;for(Node n=rows.get(i).getFirstChild();n!=null;n=n.getNextSibling())if(n instanceof Element cell&&Set.of("td","th").contains(cell.getTagName())){
                count++;out.append("<w:tc><w:tcPr><w:tcW w:w=\"").append(9000/cols).append("\" w:type=\"dxa\"/></w:tcPr>");
                int start=out.length();blocks(cell,f.element(cell),out);if(start==out.length()||out.length()<6||!out.substring(out.length()-6).equals("</w:p>"))out.append("<w:p/>");out.append("</w:tc>");
            }
            if(count==0)out.append("<w:tc><w:p/></w:tc>");out.append("</w:tr>");
        }
        out.append("</w:tbl>");
    }
}
